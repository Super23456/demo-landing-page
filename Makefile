IMAGE ?= devops-landing
TAG   ?= 1.0.0
PORT  ?= 8080

.PHONY: build run up down logs smoke scan clean

build: ## build the image
	docker build -t $(IMAGE):$(TAG) .

run: build ## run the hardened container in the foreground
	docker run --rm -p $(PORT):8080 --read-only --tmpfs /tmp \
		--cap-drop ALL --security-opt no-new-privileges:true $(IMAGE):$(TAG)

up: ## start the compose stack
	docker compose up -d --build

down: ## stop the compose stack
	docker compose down

logs: ## follow container logs
	docker compose logs -f

smoke: ## verify a running instance on $(PORT)
	curl -fsS http://localhost:$(PORT)/healthz | grep -q '^ok$$'
	curl -fsS http://localhost:$(PORT)/ | grep -q '<title>'
	curl -fsS -D - -o /dev/null http://localhost:$(PORT)/assets/css/base.css | grep -qi 'x-content-type-options'
	@echo "smoke test passed"

scan: build ## scan the image with trivy (requires trivy on PATH)
	trivy image --severity CRITICAL,HIGH --ignore-unfixed $(IMAGE):$(TAG)

clean: ## remove the built image
	-docker rmi $(IMAGE):$(TAG)
