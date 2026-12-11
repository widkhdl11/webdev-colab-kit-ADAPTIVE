# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): review

```json
{
  "product": {
    "status": "clean",
    "hash": "4a5d8c3bc91e"
  },
  "spec": {
    "status": "clean",
    "hash": "11a554808a34"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "6812b751c8df"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "4ca5c192cf33"
  },
  "implement": {
    "status": "clean",
    "hash": "8b771dffb653"
  },
  "qa": {
    "status": "clean",
    "hash": "83d2d3afa780"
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
