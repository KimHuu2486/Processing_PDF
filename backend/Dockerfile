# syntax=docker/dockerfile:1
ARG PYTHON=python:3.13-slim-trixie

FROM ${PYTHON} AS dependencies
COPY requirements.txt /tmp/
RUN python -m venv /opt/venv \
 && /opt/venv/bin/pip install --no-cache-dir --disable-pip-version-check \
      --require-hashes --only-binary :all: -r /tmp/requirements.txt \
 && /opt/venv/bin/pip uninstall --yes pip

# System programs that tools start. Add engines such as LibreOffice here, in their
# own RUN, so that a change of the application code does not rebuild them.
FROM ${PYTHON} AS system
RUN apt-get update \
 && apt-get install --yes --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin app

FROM system AS runtime
ENV PATH=/opt/venv/bin:$PATH PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY --from=dependencies /opt/venv /opt/venv
WORKDIR /srv
COPY app ./app
RUN python -m compileall -q app
USER 10001
EXPOSE 8000
# tini reaps processes that a killed tool leaves behind.
ENTRYPOINT ["tini", "--"]
CMD ["python", "-m", "app"]

# docker build --target test
FROM runtime AS test
USER root
COPY requirements.txt requirements-dev.txt pyproject.toml ./
RUN python -m venv --system-site-packages /opt/test \
 && printf '/opt/venv/lib/python3.13/site-packages\n' > /opt/test/lib/python3.13/site-packages/app.pth \
 && /opt/test/bin/pip install --no-cache-dir --disable-pip-version-check \
      --require-hashes --only-binary :all: -r requirements-dev.txt
COPY tests ./tests
USER 10001
CMD ["/opt/test/bin/python", "-m", "pytest", "-p", "no:cacheprovider"]

# The last stage is what a plain "docker build" produces.
FROM runtime
