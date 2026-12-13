.DEFAULT_GOAL := check

CHECK_TASKS := lint test build
BUILD_OUTPUTS := .cloudflare/output
TEST_OUTPUTS :=

CONTAINER_BUILD_ARGS := NODE_VERSION=$(patsubst v%,%,$(shell cat .nvmrc))
CHECK_ADMISSION := tests/container/admit
CHECK_MEMORY := 4g

override TEST_ARGS := $(value TEST_ARGS)
export CHECK_TASKS BUILD_OUTPUTS TEST_OUTPUTS TEST_ARGS CONTAINER_BUILD_ARGS CHECK_ADMISSION CHECK_MEMORY
export CHECK_TIMEOUT_SECONDS CHECK_SCRATCH_SIZE CHECK_WORK_SIZE CHECK_TMP_SIZE CHECK_NETWORK_LINT CONTAINER_IMAGE

.PHONY: acceptance check lint test build test-game-kit

check lint test build:
	@./tests/container/run $@

acceptance:
	@./tests/container/run command node src/tools/arenaAcceptance.ts

test-game-kit:
	@./tests/container/run command node node_modules/vitest/vitest.mjs run --maxWorkers=4 \
		--configLoader runner --no-cache --no-fsModuleCache \
		src/rules/boss/behaviourTraversalGoals.test.ts src/scenes/startup/BootScene.test.ts
