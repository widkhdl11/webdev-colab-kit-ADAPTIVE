# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): review

```json
{
  "product": {
    "status": "clean",
    "hash": "12eadde7f0db"
  },
  "spec": {
    "status": "clean",
    "hash": "54daa8d0d9eb"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "c35dbb5ebbff"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "040d013568e0"
  },
  "implement": {
    "status": "clean",
    "hash": "6e49b7f7434f"
  },
  "qa": {
    "status": "clean",
    "hash": "03448abaf455"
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
