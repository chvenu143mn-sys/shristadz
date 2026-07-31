# TRD-007 — DevOps & Infrastructure

| Field | Value |
|---|---|
| Document ID | TRD-007 |
| Title | DevOps & Infrastructure — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | DevOps / Platform Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-003 Backend Architecture, TRD-004 Database Design, TRD-005 API Specification, TRD-006 Security Architecture |

---

## 1. Purpose

This document specifies the DevOps and infrastructure architecture for the Shristy platform. It covers Docker containerization, Kubernetes orchestration, CI/CD pipelines, environment management, monitoring, logging, alerting, backup/disaster recovery, and cost optimization.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 Phase 1 Infrastructure

| Aspect | Current | Target |
|--------|---------|--------|
| Hosting | Vercel (Next.js) | Docker + Kubernetes (self-managed or managed K8s) |
| Database | SQLite (local file) | PostgreSQL 16 (managed or self-hosted) |
| Cache | None | Redis 7 |
| Search | None | Meilisearch 1.x |
| Storage | Local filesystem | Bunny Storage + Bunny CDN |
| CI/CD | None | GitHub Actions |
| Monitoring | None | Grafana + Prometheus + Loki |
| Logging | Console | Structured JSON → Loki |
| Environments | Dev only | Dev, Staging, Production |

### 2.2 Migration Drivers

- **Vercel limits:** 60s function timeout (video processing needs 120s+), no persistent processes for workers, no WebSocket support in serverless
- **SQLite limits:** No concurrent writes, no read replicas, no full-text search, no JSONB
- **No background jobs:** Upload processing, notifications, analytics all need async workers
- **No monitoring:** Cannot detect performance degradation or errors in production

---

## 3. Infrastructure Topology

### 3.1 Production Architecture

```
                    ┌─────────────────┐
                    │   Cloudflare /  │
                    │   Bunny CDN     │
                    │   (Edge + WAF)  │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │   Load Balancer  │
                    │   (nginx-ingress)│
                    └────────┬────────┘
                             │
          ┌──────────────────┼──────────────────┐
          │                  │                  │
   ┌──────▼──────┐   ┌──────▼──────┐   ┌──────▼──────┐
   │ Next.js     │   │ Next.js     │   │  NestJS     │
   │ Pod 1       │   │ Pod 2       │   │  Pod 1      │
   │ (BFF)       │   │ (BFF)       │   │  (API)      │
   └──────┬──────┘   └──────┬──────┘   └──────┬──────┘
          │                  │                  │
          └──────────────────┼──────────────────┘
                             │
          ┌──────────────────┼──────────────────┐
          │                  │                  │
   ┌──────▼──────┐   ┌──────▼──────┐   ┌──────▼──────┐
   │  NestJS     │   │  NestJS     │   │  NestJS     │
   │  Worker 1   │   │  Worker 2   │   │  Worker 3   │
   │ (BullMQ)    │   │ (BullMQ)    │   │ (BullMQ)    │
   └──────┬──────┘   └──────┬──────┘   └──────┬──────┘
          │                  │                  │
          └──────────────────┼──────────────────┘
                             │
          ┌──────────────────┼──────────────────┐
          │                  │                  │
   ┌──────▼──────┐   ┌──────▼──────┐   ┌──────▼──────┐
   │ PostgreSQL  │   │   Redis     │   │ Meilisearch │
   │ 16 (Primary │   │  7 (Cache + │   │  1.x        │
   │  + Replica) │   │  Queue)     │   │  (Search)   │
   └─────────────┘   └─────────────┘   └─────────────┘
                             │
                    ┌────────▼────────┐
                    │  Bunny Storage   │
                    │  (Video files)   │
                    └─────────────────┘
```

### 3.2 Kubernetes Cluster Layout

```
┌─────────────────────────────────────────────────────────────┐
│                    Kubernetes Cluster                        │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Namespace: shristy-prod                             │   │
│  │  ├── Deployment: nextjs-bff (3 replicas)             │   │
│  │  ├── Deployment: nestjs-api (3 replicas)             │   │
│  │  ├── Deployment: nestjs-worker (3 replicas)          │   │
│  │  ├── StatefulSet: redis (1 replica, persistent)      │   │
│  │  ├── StatefulSet: meilisearch (1 replica, persistent)│   │
│  │  ├── HorizontalPodAutoscaler: nextjs-bff             │   │
│  │  ├── HorizontalPodAutoscaler: nestjs-api             │   │
│  │  ├── PodDisruptionBudget: nextjs-bff                 │   │
│  │  └── PodDisruptionBudget: nestjs-api                 │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Namespace: shristy-staging                          │   │
│  │  └── (same structure, fewer replicas)                │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Namespace: monitoring                               │   │
│  │  ├── Deployment: grafana                             │   │
│  │  ├── Deployment: prometheus                          │   │
│  │  ├── StatefulSet: loki                               │   │
│  │  └── Deployment: alertmanager                        │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Namespace: ingress                                  │   │
│  │  └── Deployment: nginx-ingress-controller            │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Namespace: postgresql (external / managed)          │   │
│  │  └── (managed by cloud provider or operator)         │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 3.3 Infrastructure Components

| Component | Technology | Sizing (Prod) | Managed/Self-hosted |
|-----------|-----------|---------------|---------------------|
| K8s cluster | Kubernetes 1.30+ | 3 nodes (4 vCPU, 16GB each) | Managed (EKS/GKE/DigitalOcean) |
| Next.js BFF | Next.js 14 | 3 replicas (min), 10 (max) | Self-hosted (K8s) |
| NestJS API | NestJS 10 | 3 replicas (min), 10 (max) | Self-hosted (K8s) |
| NestJS Worker | NestJS + BullMQ | 3 replicas (min), 6 (max) | Self-hosted (K8s) |
| PostgreSQL | PostgreSQL 16 | 4 vCPU, 16GB RAM, 100GB SSD | Managed (RDS/Cloud SQL) |
| Redis | Redis 7 | 2 vCPU, 4GB RAM | Self-hosted (K8s) or managed |
| Meilisearch | Meilisearch 1.x | 2 vCPU, 4GB RAM, 50GB SSD | Self-hosted (K8s) |
| Bunny Storage | Bunny Storage | — | Managed (Bunny.net) |
| CDN | Bunny CDN | — | Managed (Bunny.net) |
| Container Registry | GitHub Container Registry | — | Managed (GitHub) |
| DNS | Cloudflare | — | Managed (Cloudflare) |

---

## 4. Docker Containerization

### 4.1 Dockerfile — Next.js BFF

```dockerfile
# Dockerfile.nextjs
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --only=production

# Build
FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Production image
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
```

### 4.2 Dockerfile — NestJS API

```dockerfile
# Dockerfile.nestjs
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --only=production

# Build
FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Production image
FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs

COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json

USER nestjs
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget --no-verbose --tries=1 --spider http://localhost:4000/health || exit 1

CMD ["node", "dist/main.js"]
```

### 4.3 Dockerfile — Worker (same as API, different entrypoint)

```dockerfile
# Dockerfile.worker
# Same as NestJS API up to runner stage
FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs

COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json

USER nestjs
CMD ["node", "dist/worker.js"]
```

### 4.4 Docker Build Requirements

- All images MUST use multi-stage builds (smaller final image)
- Base image MUST be `node:20-alpine` (small attack surface)
- Final image MUST run as non-root user (UID 1001)
- Images MUST be scanned for vulnerabilities (`trivy` in CI)
- Images MUST be tagged with: `latest`, git commit SHA, and semver (for releases)
- Images MUST be pushed to GitHub Container Registry (ghcr.io)

### 4.5 Image Sizes (Target)

| Image | Target Size | Notes |
|-------|------------|-------|
| nextjs-bff | < 200 MB | standalone output (no node_modules in image) |
| nestjs-api | < 250 MB | production deps only |
| nestjs-worker | < 250 MB | same as API |
| postgres | ~400 MB | official image |
| redis | ~40 MB | official alpine image |
| meilisearch | ~100 MB | official image |

---

## 5. Kubernetes Configuration

### 5.1 Next.js BFF Deployment

```yaml
# k8s/production/nextjs-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nextjs-bff
  namespace: shristy-prod
  labels:
    app: nextjs-bff
    tier: frontend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nextjs-bff
  template:
    metadata:
      labels:
        app: nextjs-bff
        tier: frontend
    spec:
      containers:
        - name: nextjs
          image: ghcr.io/shristy/nextjs-bff:${IMAGE_TAG}
          ports:
            - containerPort: 3000
          envFrom:
            - configMapRef:
                name: nextjs-config
            - secretRef:
                name: nextjs-secrets
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: 500m
              memory: 512Mi
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3000
            initialDelaySeconds: 10
            periodSeconds: 30
          readinessProbe:
            httpGet:
              path: /api/health
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10
      terminationGracePeriodSeconds: 30
```

### 5.2 NestJS API Deployment

```yaml
# k8s/production/nestjs-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nestjs-api
  namespace: shristy-prod
  labels:
    app: nestjs-api
    tier: backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nestjs-api
  template:
    metadata:
      labels:
        app: nestjs-api
        tier: backend
    spec:
      containers:
        - name: nestjs
          image: ghcr.io/shristy/nestjs-api:${IMAGE_TAG}
          ports:
            - containerPort: 4000
          envFrom:
            - configMapRef:
                name: nestjs-config
            - secretRef:
                name: nestjs-secrets
          resources:
            requests:
              cpu: 200m
              memory: 512Mi
            limits:
              cpu: 1000m
              memory: 1Gi
          livenessProbe:
            httpGet:
              path: /health
              port: 4000
            initialDelaySeconds: 15
            periodSeconds: 30
          readinessProbe:
            httpGet:
              path: /health
              port: 4000
            initialDelaySeconds: 10
            periodSeconds: 10
      terminationGracePeriodSeconds: 60
```

### 5.3 Worker Deployment

```yaml
# k8s/production/worker-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nestjs-worker
  namespace: shristy-prod
  labels:
    app: nestjs-worker
    tier: worker
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nestjs-worker
  template:
    metadata:
      labels:
        app: nestjs-worker
        tier: worker
    spec:
      containers:
        - name: worker
          image: ghcr.io/shristy/nestjs-api:${IMAGE_TAG}
          command: ["node", "dist/worker.js"]
          envFrom:
            - configMapRef:
                name: nestjs-config
            - secretRef:
                name: nestjs-secrets
          resources:
            requests:
              cpu: 500m
              memory: 1Gi
            limits:
              cpu: 2000m
              memory: 2Gi
      terminationGracePeriodSeconds: 120
```

- Worker has higher CPU/memory limits (video processing is resource-intensive)
- `terminationGracePeriodSeconds: 120` allows in-progress jobs to complete before pod terminates

### 5.4 HorizontalPodAutoscaler

```yaml
# k8s/production/nestjs-api-hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: nestjs-api-hpa
  namespace: shristy-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: nestjs-api
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
        - type: Pods
          value: 2
          periodSeconds: 60
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Pods
          value: 1
          periodSeconds: 60
```

### 5.5 PodDisruptionBudget

```yaml
# k8s/production/nestjs-api-pdb.yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: nestjs-api-pdb
  namespace: shristy-prod
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: nestjs-api
```

- Ensures at least 2 API pods are always available during node drains / maintenance

### 5.6 Redis StatefulSet

```yaml
# k8s/production/redis-statefulset.yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: redis
  namespace: shristy-prod
spec:
  serviceName: redis
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
        - name: redis
          image: redis:7-alpine
          command: ["redis-server", "--appendonly", "yes", "--requirepass", "$(REDIS_PASSWORD)"]
          env:
            - name: REDIS_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: redis-secret
                  key: password
          ports:
            - containerPort: 6379
          volumeMounts:
            - name: redis-data
              mountPath: /data
          resources:
            requests:
              cpu: 200m
              memory: 1Gi
            limits:
              cpu: 1000m
              memory: 2Gi
  volumeClaimTemplates:
    - metadata:
        name: redis-data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 10Gi
```

### 5.7 Ingress

```yaml
# k8s/production/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shristy-ingress
  namespace: shristy-prod
  annotations:
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/rate-limit: "100"
    nginx.ingress.kubernetes.io/rate-limit-window: "1m"
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  tls:
    - hosts:
        - shristy.app
        - api.shristy.app
      secretName: shristy-tls
  rules:
    - host: shristy.app
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: nextjs-bff
                port:
                  number: 3000
    - host: api.shristy.app
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: nestjs-api
                port:
                  number: 4000
```

---

## 6. CI/CD Pipeline

### 6.1 Pipeline Overview

```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Push to  │───>│  Lint +   │───>│  Build +  │───>│  Docker  │───>│  Deploy  │
│  branch   │    │  Typecheck│    │  Test     │    │  Build   │    │  to K8s  │
└──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘
                                      │
                                      ▼
                               ┌──────────┐
                               │  Security │
                               │  Scan     │
                               └──────────┘
```

### 6.2 GitHub Actions Workflow

```yaml
# .github/workflows/ci.yml
name: CI/CD

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

env:
  REGISTRY: ghcr.io
  IMAGE_PREFIX: ${{ github.repository_owner }}

jobs:
  lint-typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck

  test:
    runs-on: ubuntu-latest
    needs: lint-typecheck
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run test:unit
      - run: npm run test:integration
      - uses: codecov/codecov-action@v4
        with:
          token: ${{ secrets.CODECOV_TOKEN }}

  security-scan:
    runs-on: ubuntu-latest
    needs: lint-typecheck
    steps:
      - uses: actions/checkout@v4
      - run: npm audit --audit-level=high
      - uses: aquasecurity/trivy-action@master
        with:
          scan-type: fs
          scan-ref: .
          severity: HIGH,CRITICAL
          exit-code: 1

  build-and-push:
    runs-on: ubuntu-latest
    needs: [test, security-scan]
    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/develop'
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - name: Build Next.js
        uses: docker/build-push-action@v5
        with:
          context: .
          file: ./Dockerfile.nextjs
          push: true
          tags: |
            ${{ env.REGISTRY }}/${{ env.IMAGE_PREFIX }}/nextjs-bff:latest
            ${{ env.REGISTRY }}/${{ env.IMAGE_PREFIX }}/nextjs-bff:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - name: Build NestJS API
        uses: docker/build-push-action@v5
        with:
          context: .
          file: ./Dockerfile.nestjs
          push: true
          tags: |
            ${{ env.REGISTRY }}/${{ env.IMAGE_PREFIX }}/nestjs-api:latest
            ${{ env.REGISTRY }}/${{ env.IMAGE_PREFIX }}/nestjs-api:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy-staging:
    runs-on: ubuntu-latest
    needs: build-and-push
    if: github.ref == 'refs/heads/develop'
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - uses: azure/setup-kubectl@v4
      - name: Configure kubectl
        run: |
          echo "${{ secrets.STAGING_KUBECONFIG }}" | base64 -d > kubeconfig
          export KUBECONFIG=kubeconfig
      - name: Deploy to staging
        run: |
          kubectl set image deployment/nextjs-bff nextjs=ghcr.io/${{ env.IMAGE_PREFIX }}/nextjs-bff:${{ github.sha }} -n shristy-staging
          kubectl set image deployment/nestjs-api nestjs=ghcr.io/${{ env.IMAGE_PREFIX }}/nestjs-api:${{ github.sha }} -n shristy-staging
          kubectl set image deployment/nestjs-worker worker=ghcr.io/${{ env.IMAGE_PREFIX }}/nestjs-api:${{ github.sha }} -n shristy-staging
          kubectl rollout status deployment/nextjs-bff -n shristy-staging
          kubectl rollout status deployment/nestjs-api -n shristy-staging
          kubectl rollout status deployment/nestjs-worker -n shristy-staging

  deploy-production:
    runs-on: ubuntu-latest
    needs: build-and-push
    if: github.ref == 'refs/heads/main'
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: azure/setup-kubectl@v4
      - name: Configure kubectl
        run: |
          echo "${{ secrets.PRODUCTION_KUBECONFIG }}" | base64 -d > kubeconfig
          export KUBECONFIG=kubeconfig
      - name: Deploy to production
        run: |
          kubectl set image deployment/nextjs-bff nextjs=ghcr.io/${{ env.IMAGE_PREFIX }}/nextjs-bff:${{ github.sha }} -n shristy-prod
          kubectl set image deployment/nestjs-api nestjs=ghcr.io/${{ env.IMAGE_PREFIX }}/nestjs-api:${{ github.sha }} -n shristy-prod
          kubectl set image deployment/nestjs-worker worker=ghcr.io/${{ env.IMAGE_PREFIX }}/nestjs-api:${{ github.sha }} -n shristy-prod
          kubectl rollout status deployment/nextjs-bff -n shristy-prod
          kubectl rollout status deployment/nestjs-api -n shristy-prod
          kubectl rollout status deployment/nestjs-worker -n shristy-prod
```

### 6.3 Branch Strategy

| Branch | Environment | Trigger | Auto-deploy |
|--------|-------------|---------|-------------|
| `feature/*` | None (PR only) | PR opened/updated | No — CI runs lint/test/scan |
| `develop` | Staging | Push to develop | Yes — build + deploy to staging |
| `main` | Production | Push to main (via PR merge) | Yes — build + deploy to production |
| `hotfix/*` | Staging → Production | PR to main | Yes — fast-track deploy |

### 6.4 Deployment Strategy

**Rolling Update (default):**

- New pods are created gradually, old pods terminated gradually
- `maxSurge: 1` (one extra pod during update)
- `maxUnavailable: 0` (no downtime)
- Health check gates: new pod must pass readiness check before old pod is terminated

**Blue/Green (for major releases):**

- Deploy new version to separate deployment (e.g., `nestjs-api-blue`)
- Run smoke tests against blue
- Switch service selector to point to blue
- Keep green running for 15 minutes for quick rollback
- Terminate green after 15 minutes

**Canary (future, with service mesh):**

- Route 5% of traffic to new version
- Monitor error rate for 10 minutes
- If error rate < 0.1%, route 25% → 50% → 100%
- If error rate > 1%, rollback to 0%

### 6.5 Rollback

```bash
# Rollback to previous deployment
kubectl rollout undo deployment/nestjs-api -n shristy-prod

# Rollback to specific revision
kubectl rollout undo deployment/nestjs-api --to-revision=3 -n shristy-prod

# Check rollout history
kubectl rollout history deployment/nestjs-api -n shristy-prod
```

- Rollback MUST be possible within 2 minutes
- Database migrations MUST be backward-compatible (see §9.3)

---

## 7. Environment Management

### 7.1 Environments

| Environment | Branch | Namespace | URL | Purpose |
|-------------|--------|-----------|-----|---------|
| Local | — | — | `localhost:3000` | Development |
| Staging | `develop` | `shristy-staging` | `staging.shristy.app` | Pre-production testing |
| Production | `main` | `shristy-prod` | `shristy.app` | Live |

### 7.2 Configuration Management

| Config Type | Storage | Method |
|-------------|---------|--------|
| Non-sensitive (API URLs, feature flags) | Kubernetes ConfigMap | `configMapRef` in deployment |
| Sensitive (passwords, API keys) | Kubernetes Secret (base64) + external secrets manager | `secretRef` in deployment |
| Environment-specific | Separate ConfigMap/Secret per namespace | `shristy-staging-config`, `shristy-prod-config` |

### 7.3 ConfigMap Example

```yaml
# k8s/production/nestjs-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: nestjs-config
  namespace: shristy-prod
data:
  NODE_ENV: "production"
  PORT: "4000"
  DATABASE_URL: "postgresql://shristy-prod:5432/shristy"
  REDIS_URL: "redis://redis:6379"
  MEILISEARCH_URL: "http://meilisearch:7700"
  BUNNY_STORAGE_URL: "https://storage.bunny.net/shristy"
  BUNNY_CDN_URL: "https://cdn.bunny.cc/shristy"
  JWT_ISSUER: "shristy"
  JWT_AUDIENCE: "shristy-web"
  JWT_EXPIRES_IN: "900"
  REFRESH_TOKEN_TTL: "2592000"
  RATE_LIMIT_WINDOW: "60"
  FEED_CACHE_TTL: "30"
  LOG_LEVEL: "info"
```

### 7.4 Secret Management

```yaml
# k8s/production/nestjs-secrets.yaml (template — actual values from secrets manager)
apiVersion: v1
kind: Secret
metadata:
  name: nestjs-secrets
  namespace: shristy-prod
type: Opaque
stringData:
  DATABASE_PASSWORD: "${DATABASE_PASSWORD}"
  REDIS_PASSWORD: "${REDIS_PASSWORD}"
  JWT_SECRET: "${JWT_SECRET}"
  JWT_REFRESH_SECRET: "${JWT_REFRESH_SECRET}"
  BUNNY_STORAGE_API_KEY: "${BUNNY_STORAGE_API_KEY}"
  MEILISEARCH_API_KEY: "${MEILISEARCH_API_KEY}"
  SMTP_PASSWORD: "${SMTP_PASSWORD}"
  OAUTH_GOOGLE_CLIENT_SECRET: "${OAUTH_GOOGLE_CLIENT_SECRET}"
```

- Secrets are managed by External Secrets Operator (syncs from Doppler / AWS Secrets Manager)
- Secrets are NEVER stored in Git (only templates with placeholders)
- Secrets are rotated per TRD-006 §7.2

### 7.5 Feature Flags

| Flag | Default | Description |
|------|---------|-------------|
| `ENABLE_OAUTH` | false | Enable Google OAuth login |
| `ENABLE_PUSH_NOTIFICATIONS` | false | Enable FCM/APNs push |
| `ENABLE_WEBSOCKET` | true | Enable real-time notifications |
| `ENABLE_ANALYTICS` | true | Enable analytics event ingestion |
| `MAINTENANCE_MODE` | false | Return 503 for all non-health requests |

- Feature flags are stored in `AppSetting` table and cached in Redis
- Changes take effect within 30 seconds (cache TTL)
- `MAINTENANCE_MODE` bypasses cache (checked on every request)

---

## 8. Monitoring & Observability

### 8.1 Monitoring Stack

```
┌──────────────────────────────────────────────────────┐
│                   Grafana (Dashboards)                │
└───────────────────────┬──────────────────────────────┘
                        │
         ┌──────────────┼──────────────┐
         │              │              │
┌────────▼───────┐ ┌───▼────────┐ ┌───▼──────────┐
│  Prometheus    │ │   Loki     │ │ AlertManager  │
│  (Metrics)     │ │  (Logs)    │ │  (Alerts)     │
└────────┬───────┘ └───┬────────┘ └───┬──────────┘
         │              │              │
         │       ┌──────┴──────┐      │
         │       │  Promtail   │      │
         │       │  (Log shipper)│     │
         │       └──────┬──────┘      │
         │              │              │
┌────────▼──────────────▼──────────────▼──────────┐
│              Kubernetes Pods                     │
│  (exporters, sidecars, application metrics)      │
└─────────────────────────────────────────────────┘
```

### 8.2 Metrics

**Application Metrics (NestJS → Prometheus):**

| Metric | Type | Labels | Description |
|--------|------|--------|-------------|
| `http_requests_total` | Counter | method, route, status | Total HTTP requests |
| `http_request_duration_seconds` | Histogram | method, route | Request latency |
| `http_requests_in_flight` | Gauge | — | Current in-flight requests |
| `feed_cache_hit_total` | Counter | category | Feed cache hits |
| `feed_cache_miss_total` | Counter | category | Feed cache misses |
| `video_processing_duration_seconds` | Histogram | — | Video processing time |
| `video_processing_total` | Counter | status | Videos processed (success/fail) |
| `queue_depth` | Gauge | queue | BullMQ queue depth |
| `queue_jobs_completed_total` | Counter | queue | Jobs completed |
| `queue_jobs_failed_total` | Counter | queue | Jobs failed |
| `db_connections_active` | Gauge | — | Active DB connections |
| `db_query_duration_seconds` | Histogram | query | DB query latency |
| `redis_operations_total` | Counter | operation | Redis operations |
| `websocket_connections` | Gauge | — | Active WS connections |
| `notifications_sent_total` | Counter | type | Notifications sent |

**Infrastructure Metrics:**

| Metric | Source | Description |
|--------|--------|-------------|
| `node_cpu_usage_percent` | node-exporter | CPU usage per node |
| `node_memory_usage_bytes` | node-exporter | Memory usage per node |
| `node_disk_usage_percent` | node-exporter | Disk usage per node |
| `kube_pod_status_phase` | kube-state-metrics | Pod status |
| `kube_deployment_status_replicas` | kube-state-metrics | Replica count |
| `kube_hpa_status_current_replicas` | kube-state-metrics | HPA current replicas |
| `nginx_requests_total` | nginx-ingress | Ingress requests |
| `nginx_request_duration_seconds` | nginx-ingress | Ingress latency |

**PostgreSQL Metrics (postgres-exporter):**

| Metric | Description |
|--------|-------------|
| `pg_up` | PostgreSQL is up (1) or down (0) |
| `pg_connections_active` | Active connections |
| `pg_connections_idle` | Idle connections |
| `pg_database_size_bytes` | Database size |
| `pg_stat_user_tables_seq_scan` | Sequential scans (should be low) |
| `pg_locks_count` | Number of locks |
| `pg_replication_lag_seconds` | Replica lag |

### 8.3 Dashboards

| Dashboard | Panels | Refresh |
|-----------|--------|---------|
| Overview | Request rate, error rate, p95 latency, pod count, queue depth | 10s |
| API Performance | Requests by endpoint, latency percentiles, status codes | 10s |
| Feed Engine | Cache hit rate, feed query time, trending score distribution | 30s |
| Upload Pipeline | Queue depth, processing time, success/fail rate | 30s |
| Database | Connections, slow queries, replication lag, table sizes | 30s |
| Redis | Memory usage, hit rate, operations/sec, evictions | 10s |
| Infrastructure | CPU, memory, disk, network per node | 10s |
| Kubernetes | Pod status, HPA, deployments, events | 10s |

### 8.4 Alerting Rules

```yaml
# Prometheus alerting rules
groups:
  - name: api-alerts
    rules:
      - alert: HighErrorRate
        expr: |
          rate(http_requests_total{status=~"5.."}[5m])
          / rate(http_requests_total[5m]) > 0.01
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "API error rate > 1%"
          description: "5xx error rate is {{ $value | humanizePercentage }} for 5 minutes"

      - alert: HighLatency
        expr: |
          histogram_quantile(0.95,
            rate(http_request_duration_seconds_bucket[5m])
          ) > 1.0
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "API p95 latency > 1 second"

      - alert: PodCrashLooping
        expr: rate(kube_pod_container_status_restarts_total[5m]) > 0
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "Pod {{ $labels.pod }} is crash-looping"

      - alert: QueueBacklog
        expr: queue_depth > 100
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Queue {{ $labels.queue }} backlog > 100"

      - alert: DatabaseDown
        expr: pg_up == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "PostgreSQL is down"

      - alert: RedisDown
        expr: redis_up == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Redis is down"

      - alert: ReplicationLag
        expr: pg_replication_lag_seconds > 5
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "PostgreSQL replication lag > 5 seconds"

      - alert: DiskSpaceLow
        expr: |
          (node_filesystem_avail_bytes / node_filesystem_size_bytes) * 100 < 15
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Disk space < 15% on {{ $labels.instance }}"
```

### 8.5 Alert Routing

| Severity | Notification Channel | Response Time |
|----------|---------------------|---------------|
| Critical | PagerDuty (page on-call) + Slack #alerts | 15 min |
| Warning | Slack #alerts | 1 hour |
| Info | Slack #alerts-info | Next business day |

---

## 9. Logging

### 9.1 Log Format

All application logs are structured JSON:

```json
{
  "timestamp": "2026-07-25T14:30:00.123Z",
  "level": "info",
  "message": "Request completed",
  "requestId": "req_abc123",
  "method": "GET",
  "path": "/api/v1/feed",
  "statusCode": 200,
  "durationMs": 42,
  "userId": "clx9...",
  "ip": "203.0.113.42",
  "userAgent": "Mozilla/5.0..."
}
```

### 9.2 Log Levels

| Level | Usage | Examples |
|-------|-------|---------|
| `error` | Failures requiring investigation | Unhandled exceptions, DB errors, 5xx responses |
| `warn` | Unexpected but non-fatal events | Rate limit hit, cache miss, deprecated API usage |
| `info` | Normal operations | Request completed, video published, user registered |
| `debug` | Detailed diagnostic info | SQL queries, cache keys, ranking scores (dev only) |
| `trace` | Very detailed (function-level) | Variable values, execution flow (dev only) |

- Production log level: `info`
- Staging log level: `debug`
- Local dev log level: `debug` (pretty-printed, not JSON)

### 9.3 Log Pipeline

```
Pod (stdout/stderr)
    │
    ▼
Promtail (DaemonSet on each node)
    │
    │ Reads container logs from /var/log/containers/
    ▼
Loki (single instance, persistent volume)
    │
    ▼
Grafana (LogQL queries in dashboards)
```

### 9.4 Log Retention

| Log Type | Retention | Storage |
|----------|-----------|---------|
| Application logs | 30 days | Loki (local SSD) |
| Access logs (nginx) | 14 days | Loki |
| Audit logs | 2 years | PostgreSQL (partitioned) |
| Kubernetes events | 7 days | Loki |

### 9.5 Sensitive Data in Logs

The following MUST NEVER appear in logs:

- Passwords (plaintext or hashed)
- JWT tokens (access or refresh)
- API keys / secrets
- Email addresses (unless audit context requires it)
- Full credit card numbers (N/A for Phase 1 — no payments)
- `Authorization` header values (redacted to `Bearer ***`)

### 9.6 Distributed Tracing (Future)

- OpenTelemetry instrumentation in NestJS and Next.js
- Traces exported to Jaeger or Grafana Tempo
- Trace ID propagated via `X-Trace-Id` header
- Correlated with logs (Loki can filter by trace ID)

---

## 10. Database Operations

### 10.1 PostgreSQL Management

| Task | Frequency | Method |
|------|-----------|--------|
| Full backup | Daily at 2:00 AM | `pg_basebackup` or managed snapshot |
| WAL archiving | Continuous | PostgreSQL WAL + archive_command |
| Logical backup | Weekly (Sunday) | `pg_dump` |
| Vacuum analyze | Auto (autovacuum) | PostgreSQL built-in |
| Index rebuild | On bloat > 30% | `REINDEX CONCURRENTLY` |
| Statistics update | Daily | `ANALYZE` |
| Connection pool check | Continuous | PgBouncer monitoring |

### 10.2 Migration Strategy

```bash
# Deploy with migration
kubectl rollout pause deployment/nestjs-api -n shristy-prod
kubectl exec deployment/nestjs-api -n shristy-prod -- npx prisma migrate deploy
kubectl rollout resume deployment/nestjs-api -n shristy-prod
```

**Migration Rules:**

- Migrations MUST be backward-compatible (old code must work with new schema)
- Breaking migrations MUST be done in two phases:
  1. Deploy migration that adds new columns/tables (old code ignores them)
  2. Deploy code that uses new columns/tables
  3. Deploy migration that removes old columns (after all old code is retired)
- Migrations MUST be tested on staging first
- Migrations MUST be reversible (`prisma migrate resolve --rolled-back`)

### 10.3 Read Replica Management

- Read replicas are async — lag is typically < 1 second
- Application routes reads to replica, writes to primary (see TRD-004 §3.3)
- If replica lag > 5 seconds, alert and fall back to primary
- Replica can be promoted to primary in disaster recovery (see §11)

---

## 11. Backup & Disaster Recovery

### 11.1 Backup Strategy

| Type | Frequency | Retention | Storage |
|------|-----------|-----------|---------|
| PostgreSQL base backup | Daily (2:00 AM) | 7 days | Cloud snapshot |
| WAL archive | Continuous | 7 days | Object storage (Bunny/S3) |
| PostgreSQL logical dump | Weekly (Sunday) | 4 weeks | Bunny Storage |
| Redis snapshot | Every 6 hours | 2 days | Cloud snapshot |
| Meilisearch dump | Daily (3:00 AM) | 7 days | Bunny Storage |
| Kubernetes PVC snapshot | Daily (2:00 AM) | 7 days | Cloud snapshot |

### 11.2 RPO and RTO

| Metric | Target | How |
|--------|--------|-----|
| RPO (Recovery Point Objective) | ≤ 5 minutes | WAL archiving ensures max 5 min of data loss |
| RTO (Recovery Time Objective) | ≤ 30 minutes | Promote replica + reconfigure app |

### 11.3 Disaster Recovery Plan

```
1. DETECT FAILURE
   - Health check fails (pg_up == 0)
   - Alert fires (PagerDuty pages on-call)
   │
2. ASSESS
   - Is primary down or just unreachable?
   - Is replica still healthy?
   - Is this a network issue or DB failure?
   │
3. DECIDE
   - If primary is unrecoverable: promote replica
   - If primary is recoverable: wait for recovery (up to 10 min)
   │
4. PROMOTE REPLICA (if needed)
   - pg_ctl promote on replica
   - Update PgBouncer to point to promoted replica
   - Update Kubernetes ConfigMap with new primary URL
   - Rolling restart of NestJS pods
   │
5. VERIFY
   - Health check passes
   - Smoke test: can users log in? Can feed load?
   - Monitor for 30 minutes
   │
6. REBUILD
   - Set up new replica from promoted primary
   - Restore WAL archive to verify point-in-time recovery
   │
7. POST-MORTEM
   - Document root cause
   - Update DR plan with lessons learned
```

### 11.4 Backup Testing

- Backup restore MUST be tested monthly in staging
- Test procedure:
  1. Restore PostgreSQL from latest backup into staging
  2. Verify row counts match production
  3. Run sample queries
  4. Verify application works against restored data
- Test results MUST be logged with: date, backup source, restore time, verification status

---

## 12. Health Checks

### 12.1 Health Endpoints

| Endpoint | Purpose | Checks |
|----------|---------|--------|
| `GET /health` (NestJS) | Liveness probe | Process is running |
| `GET /health/ready` (NestJS) | Readiness probe | DB connected, Redis connected, Meilisearch connected |
| `GET /api/health` (Next.js) | Liveness/readiness | Process is running |

### 12.2 Health Response

```json
{
  "status": "healthy",
  "timestamp": "2026-07-25T14:30:00.000Z",
  "checks": {
    "database": "healthy",
    "redis": "healthy",
    "meilisearch": "healthy",
    "bunnyStorage": "healthy"
  },
  "version": "1.0.0",
  "uptime": 3600
}
```

- If any dependency is down, `status` is `"degraded"` and the corresponding check is `"unhealthy"`
- Liveness probe (`/health`) always returns 200 if the process is running (even if deps are down)
- Readiness probe (`/health/ready`) returns 503 if any dependency is down — pod is removed from service

---

## 13. Cost Optimization

### 13.1 Cost Breakdown (Estimated Monthly)

| Resource | Spec | Cost (USD/mo) | Notes |
|----------|------|---------------|-------|
| K8s cluster (3 nodes) | 4 vCPU, 16GB each | $150 | DigitalOcean/GKE |
| PostgreSQL (managed) | 4 vCPU, 16GB, 100GB | $200 | RDS/Cloud SQL |
| Redis | 2 vCPU, 4GB | $40 | Self-hosted on K8s |
| Meilisearch | 2 vCPU, 4GB, 50GB | $40 | Self-hosted on K8s |
| Bunny Storage | 500 GB | $5 | $0.01/GB |
| Bunny CDN | 10 TB egress | $50 | $0.005/GB |
| Container Registry | 10 GB | $0 | GitHub (free) |
| DNS (Cloudflare) | — | $0 | Free tier |
| Monitoring (Grafana Cloud) | — | $0 | Free tier (up to 50GB logs) |
| **Total** | | **~$485/mo** | |

### 13.2 Cost Optimization Strategies

| Strategy | Saving | Implementation |
|----------|--------|----------------|
| Spot/preemptible nodes for workers | 60% on worker nodes | K8s node affinity: workers on spot nodes |
| CDN caching for feed thumbnails | 30% on egress | `Cache-Control: public, max-age=86400` on thumbnails |
| Redis memory optimization | 20% on Redis | `maxmemory-policy: allkeys-lru`, TTL on all keys |
| Meilisearch index optimization | 20% on Meilisearch | Only index searchable attributes, not all fields |
| Log retention reduction | 30% on Loki | 30-day retention (not 90) for application logs |
| HPA scale-down at night | 30% on API pods | `scaleDown.stabilizationWindowSeconds: 300` allows scaling to min at night |

### 13.3 Bunny CDN Cost Control

- Bunny CDN is the primary cost driver (video bandwidth)
- Videos are served via HLS — only requested segments are downloaded
- CDN cache hit ratio target: > 90% (cached segments reduce origin pulls)
- `Cache-Control: public, max-age=31536000, immutable` on video segments (they never change)
- `Cache-Control: public, max-age=86400` on thumbnails

---

## 14. Constraints & Trade-offs

### 14.1 Managed K8s vs Self-Managed

**Decision:** Managed Kubernetes (DigitalOcean/GKE/EKS).

**Trade-off:** Managed K8s costs ~$70/month more than self-managed (control plane fee). But it eliminates etcd management, certificate rotation, and control plane HA. For a small team, the operational savings justify the cost.

### 14.2 Managed PostgreSQL vs Self-Hosted

**Decision:** Managed PostgreSQL (RDS/Cloud SQL).

**Trade-off:** Managed PostgreSQL costs ~2x self-hosted. But it includes automated backups, point-in-time recovery, automated failover, security patching, and read replicas. For production data, the reliability and reduced operational burden justify the cost. Self-hosted PostgreSQL on K8s is acceptable for staging.

### 14.3 Redis on K8s vs Managed

**Decision:** Redis self-hosted on K8s (Phase 1), managed Redis (future).

**Trade-off:** Self-hosted Redis on K8s is cheaper but requires manual management (persistence, failover, scaling). For Phase 1 (single Redis instance, cache + queue), self-hosting is acceptable. When Redis becomes critical (if we add session storage or distributed locks), migrate to managed Redis with HA.

### 14.4 CI/CD: GitHub Actions vs Self-Hosted Runners

**Decision:** GitHub Actions hosted runners (Phase 1), self-hosted runners (future).

**Trade-off:** GitHub-hosted runners are free for public repos and included in GitHub Teams for private repos. They have a 6-hour job limit and shared resources. For Phase 1, this is sufficient. When build times exceed 10 minutes (due to Docker layer caching limits), switch to self-hosted runners with persistent cache.

---

## 15. Acceptance Criteria

### 15.1 Containerization

- [ ] All services have multi-stage Dockerfiles
- [ ] Final images run as non-root user
- [ ] Images are < 300 MB each
- [ ] Images are scanned with Trivy (no high/critical vulnerabilities)
- [ ] Images are pushed to GHCR with SHA tags

### 15.2 Kubernetes

- [ ] All deployments have liveness and readiness probes
- [ ] All deployments have resource requests and limits
- [ ] HPA is configured for nextjs-bff, nestjs-api, nestjs-worker
- [ ] PodDisruptionBudget ensures minimum availability
- [ ] Ingress has TLS with automatic certificate renewal
- [ ] ConfigMaps and Secrets are separate (no secrets in ConfigMaps)

### 15.3 CI/CD

- [ ] Push to `develop` deploys to staging automatically
- [ ] Push to `main` deploys to production automatically
- [ ] PRs trigger lint, typecheck, test, and security scan
- [ ] Deployment rollback is possible within 2 minutes
- [ ] Database migrations run before pod rollout

### 15.4 Monitoring

- [ ] Prometheus scrapes all pods (metrics endpoint)
- [ ] Grafana has dashboards for: Overview, API, Feed, Upload, Database, Redis, K8s
- [ ] Alerts are configured for: high error rate, high latency, pod crash-looping, queue backlog, DB down, Redis down, disk space low
- [ ] Critical alerts page on-call via PagerDuty
- [ ] All alerts have runbook links in annotations

### 15.5 Logging

- [ ] All application logs are structured JSON
- [ ] Logs are shipped to Loki via Promtail
- [ ] Logs are searchable in Grafana (LogQL)
- [ ] No sensitive data appears in logs
- [ ] Log retention is 30 days (application) / 2 years (audit)

### 15.6 Backup & DR

- [ ] Daily PostgreSQL backup completes successfully
- [ ] WAL archiving is enabled
- [ ] Backup restore is tested monthly in staging
- [ ] RPO ≤ 5 minutes (verified by restore test)
- [ ] RTO ≤ 30 minutes (verified by failover drill)
- [ ] DR plan is documented and accessible

### 15.7 Cost

- [ ] Monthly cost is tracked and reported
- [ ] CDN cache hit ratio > 90%
- [ ] HPA scales down to min replicas during low traffic
- [ ] No unnecessary resources (idle pods, unused PVs)

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | DevOps Engineering |
