ARG NODE_VERSION=26.15.1

# The toolchain. It holds no project file, so dependency changes leave its layers cached.
FROM node:${NODE_VERSION}-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be AS toolchain

COPY --from=koalaman/shellcheck:v0.12.0@sha256:58f379f5dc85dd049c9795f66706745f7cf9c8638f5149f4a5b87c0d42de4149 \
    /bin/shellcheck /usr/local/bin/shellcheck

# The digest selects the base image, so this fails when it does not hold the .nvmrc version
# that the Makefile passes.
ARG NODE_VERSION
RUN test "$(node --version)" = "v${NODE_VERSION}"

# UID 19001 is the user that tests/container/run starts containers as.
USER 19001:19001
ENV HOME=/tmp HUSKY=0
WORKDIR /work
ENTRYPOINT []

# The local check image: the toolchain with the lockfile's dependencies, which
# tests/container/check copies into a work copy that has no node_modules.
FROM toolchain AS check

USER root
RUN install -d -m 0755 -o 19001 -g 19001 /opt/check
USER 19001:19001
COPY --chown=19001:19001 package.json package-lock.json /opt/check/
WORKDIR /opt/check
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY --chown=19001:19001 tests/container/check /opt/check/run
ENV PATH=/opt/check/node_modules/.bin:${PATH}
WORKDIR /work
