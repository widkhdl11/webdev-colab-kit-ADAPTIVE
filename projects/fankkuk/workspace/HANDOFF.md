# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): deploy

```json
{
  "product": {
    "status": "clean",
    "hash": "40f48beb8a6f"
  },
  "spec": {
    "status": "clean",
    "hash": "d633c05791b7"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "ac8dcbd1f0d5"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "530f5e25e484"
  },
  "implement": {
    "status": "clean",
    "hash": "9da37ca64979"
  },
  "qa": {
    "status": "clean",
    "hash": "6dc31bf653c9"
  },
  "review": {
    "status": "clean",
    "hash": "f231542a4370"
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
