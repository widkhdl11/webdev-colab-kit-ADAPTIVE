# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): deploy

```json
{
  "product": {
    "status": "clean",
    "hash": "4a5d8c3bc91e"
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
    "hash": "3d093cee429e"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "cf532293ea1c"
  },
  "implement": {
    "status": "clean",
    "hash": "141863861f1d"
  },
  "qa": {
    "status": "clean",
    "hash": "94afce209d55"
  },
  "review": {
    "status": "clean",
    "hash": "51f228d56eb9"
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
