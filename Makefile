.DEFAULT_GOAL := check

CHECK_TASKS := lint test build
BUILD_OUTPUTS := .cloudflare/output
TEST_OUTPUTS :=

CONTAINER_BUILD_ARGS := NODE_VERSION=$(patsubst v%,%,$(shell cat .nvmrc))
CHECK_ADMISSION := tests/container/admit

# Make imports the environment, so only a command-line ARGS narrows `make test`.
ifeq ($(origin ARGS),command line)
override ARGS := $(value ARGS)
else
override ARGS :=
endif
export CHECK_TASKS BUILD_OUTPUTS TEST_OUTPUTS ARGS CONTAINER_BUILD_ARGS CHECK_ADMISSION CHECK_MEMORY
export CHECK_TIMEOUT_SECONDS CHECK_SCRATCH_SIZE CHECK_WORK_SIZE CHECK_TMP_SIZE CHECK_NETWORK_LINT CONTAINER_IMAGE

.PHONY: acceptance check lint test build smoke test-game-kit typecheck

check lint test build:
	@./tests/container/run $@

acceptance:
	@./tests/container/run command node src/tools/arenaAcceptance.ts

smoke typecheck:
	@./tests/container/run command ./tests/container/check $@

test-game-kit:
	@./tests/container/run command ./tests/container/check game-kit-test
