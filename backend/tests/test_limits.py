from app.limits import ClientAddress, OutboundBudget, RateLimiter


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


def test_bucket_allows_a_burst_then_reports_the_wait() -> None:
    clock = Clock()
    limiter = RateLimiter(capacity=5, per_seconds=600, clock=clock)
    assert [limiter.take("a") for _ in range(5)] == [0] * 5
    assert limiter.take("a") == 120
    assert limiter.take("b") == 0
    clock.now = 120
    assert limiter.take("a") == 0
    assert limiter.take("a") == 120


def test_refilled_buckets_are_forgotten() -> None:
    clock = Clock()
    limiter = RateLimiter(capacity=1, per_seconds=10, clock=clock)
    limiter.take("203.0.113.1")
    clock.now = 11
    limiter.purge()
    assert len(limiter) == 0


def test_outbound_budget_resets_each_utc_day() -> None:
    clock = Clock()
    budget = OutboundBudget(daily_bytes=100, client_daily_bytes=100, clock=clock)
    assert budget.reserve("a", 60)
    assert not budget.reserve("b", 41)
    budget.refund("a", 60)
    assert budget.reserve("a", 100)
    assert budget.is_used_up("b")
    assert budget.seconds_until_reset() == 86400
    clock.now = 86400
    assert not budget.is_used_up("a")


def test_one_client_cannot_use_the_budget_of_all() -> None:
    clock = Clock()
    budget = OutboundBudget(daily_bytes=100, client_daily_bytes=40, clock=clock)
    assert budget.reserve("a", 30)
    assert not budget.reserve("a", 11)
    assert budget.reserve("a", 10)
    assert budget.is_used_up("a")
    assert not budget.is_used_up("b")
    assert budget.reserve("b", 40)
    budget.refund("a", 10)
    assert not budget.is_used_up("a")
    # Addresses are not kept longer than they are needed.
    budget.refund("a", 30)
    assert len(budget) == 1
    clock.now = 86400
    budget.purge()
    assert len(budget) == 0


def test_refund_after_midnight_does_not_enlarge_the_new_day() -> None:
    clock = Clock()
    budget = OutboundBudget(daily_bytes=100, client_daily_bytes=100, clock=clock)
    budget.reserve("a", 60)
    clock.now = 86400
    budget.refund("a", 60)
    assert not budget.reserve("a", 101)


def test_forwarded_header_is_ignored_unless_proxies_are_trusted() -> None:
    assert ClientAddress(0).resolve("10.0.0.9", "1.1.1.1") == "10.0.0.9"


def test_uses_the_address_added_by_the_trusted_proxy_not_the_client() -> None:
    address = ClientAddress(1)
    assert address.resolve("10.0.0.9", "6.6.6.6, 203.0.113.7") == "203.0.113.7"
    assert address.resolve("10.0.0.9", None) == "10.0.0.9"
    assert address.resolve("10.0.0.9", "not-an-ip") == "10.0.0.9"
    assert ClientAddress(3).resolve("10.0.0.9", "1.1.1.1") == "10.0.0.9"


def test_ipv6_clients_share_a_bucket_per_64_prefix() -> None:
    address = ClientAddress(1)
    first = address.resolve(None, "2001:db8:1:2::1")
    assert first == address.resolve(None, "2001:db8:1:2:ffff::9")
    assert first != address.resolve(None, "2001:db8:1:3::1")
