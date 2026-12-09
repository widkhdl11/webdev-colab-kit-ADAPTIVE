# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): review

```json
{
  "product": {
    "status": "clean",
    "hash": "77e60baa0886"
  },
  "spec": {
    "status": "clean",
    "hash": "486f75df05f3"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "cadcf05db2de"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "cf532293ea1c"
  },
  "implement": {
    "status": "clean",
    "hash": "247e3999c5f8"
  },
  "qa": {
    "status": "clean",
    "hash": "8721b38b6f36"
  },
  "review": {
    "status": "dirty",
    "hash": null
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
