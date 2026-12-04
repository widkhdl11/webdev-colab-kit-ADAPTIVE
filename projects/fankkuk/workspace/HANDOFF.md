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
    "hash": "7ad3134c657e"
  },
  "qa": {
    "status": "clean",
    "hash": "aa304e67db25"
  },
  "review": {
    "status": "clean",
    "hash": "e611e8e599bc"
  },
  "deploy": {
    "status": "clean",
    "hash": "bbe145312555"
  }
}
```
