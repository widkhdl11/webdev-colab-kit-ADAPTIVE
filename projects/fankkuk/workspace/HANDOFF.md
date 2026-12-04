# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): 없음 — 전부 clean

```json
{
  "product": {
    "status": "clean",
    "hash": "40f48beb8a6f"
  },
  "spec": {
    "status": "clean",
    "hash": "303a52185a69"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "594c68d77a26"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "49af2d71f88e"
  },
  "implement": {
    "status": "clean",
    "hash": "030896f91d33"
  },
  "qa": {
    "status": "clean",
    "hash": "24bb1ac93df7"
  },
  "review": {
    "status": "clean",
    "hash": "1dfd550039e5"
  },
  "deploy": {
    "status": "clean",
    "hash": "d1a1e9215e4c"
  }
}
```
