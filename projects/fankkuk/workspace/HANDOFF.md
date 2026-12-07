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
    "hash": "e779a8af582b"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "530f5e25e484"
  },
  "implement": {
    "status": "clean",
    "hash": "4d5de98ec101"
  },
  "qa": {
    "status": "clean",
    "hash": "4b795d515ed0"
  },
  "review": {
    "status": "clean",
    "hash": "11a8370478d7"
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
