"""Request and transfer limits. All state is in memory and is lost on restart."""

import ipaddress
import math
import time
from collections.abc import Callable

Clock = Callable[[], float]
_DAY = 86400


class RateLimiter:
    """A token bucket per client."""

    def __init__(self, capacity: int, per_seconds: float, clock: Clock = time.monotonic) -> None:
        self._capacity = capacity
        self._rate = capacity / per_seconds
        self._clock = clock
        self._buckets: dict[str, tuple[float, float]] = {}

    def __len__(self) -> int:
        return len(self._buckets)

    def _level(self, tokens: float, updated: float) -> float:
        return min(self._capacity, tokens + (self._clock() - updated) * self._rate)

    def take(self, client: str) -> int:
        """Use one token. Return 0, or the seconds to wait when none is left."""
        now = self._clock()
        tokens = self._level(*self._buckets.get(client, (self._capacity, now)))
        # Tolerance for rounding, so waiting the announced time is always enough.
        allowed = tokens >= 1 - 1e-9
        self._buckets[client] = (max(0.0, tokens - 1) if allowed else tokens, now)
        return 0 if allowed else max(1, math.ceil((1 - tokens) / self._rate - 1e-6))

    def purge(self) -> None:
        """Forget clients whose bucket is full again."""
        self._buckets = {
            client: bucket
            for client, bucket in self._buckets.items()
            if self._level(*bucket) < self._capacity
        }


class OutboundBudget:
    """Bytes of results that may be sent per UTC day, to all clients and to each of them."""

    def __init__(self, daily_bytes: int, client_daily_bytes: int, clock: Clock = time.time) -> None:
        self._limit = daily_bytes
        self._client_limit = client_daily_bytes
        self._clock = clock
        self._day = self._today()
        self._used = 0
        self._used_by: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._used_by)

    def _today(self) -> int:
        return int(self._clock() // _DAY)

    def _roll(self) -> None:
        if self._today() != self._day:
            self._day, self._used = self._today(), 0
            self._used_by.clear()

    def is_used_up(self, client: str) -> bool:
        self._roll()
        return self._used >= self._limit or self._used_by.get(client, 0) >= self._client_limit

    def reserve(self, client: str, size: int) -> bool:
        self._roll()
        used_by_client = self._used_by.get(client, 0) + size
        if self._used + size > self._limit or used_by_client > self._client_limit:
            return False
        self._used += size
        self._used_by[client] = used_by_client
        return True

    def refund(self, client: str, size: int) -> None:
        """Return a reservation that was never sent."""
        self._roll()
        self._used = max(0, self._used - size)
        if (left := self._used_by.pop(client, 0) - size) > 0:
            self._used_by[client] = left

    def purge(self) -> None:
        """Forget the clients of an earlier day."""
        self._roll()

    def seconds_until_reset(self) -> int:
        return math.ceil(_DAY - self._clock() % _DAY)


class ClientAddress:
    """Finds the client's address when a known number of proxies is in front."""

    def __init__(self, trusted_proxy_hops: int) -> None:
        self._hops = trusted_proxy_hops

    def resolve(self, peer: str | None, forwarded_for: str | None) -> str:
        candidate = peer or "unknown"
        if self._hops and forwarded_for:
            chain = [item.strip() for item in forwarded_for.split(",")]
            # Entries further left were supplied by the client and can be forged.
            if len(chain) >= self._hops and _parse(chain[-self._hops]):
                candidate = chain[-self._hops]
        address = _parse(candidate)
        if isinstance(address, ipaddress.IPv6Address):
            return str(ipaddress.ip_network((address, 64), strict=False))
        return candidate


def _parse(value: str) -> ipaddress.IPv4Address | ipaddress.IPv6Address | None:
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None
