# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): 없음 — 전부 clean

```json
{
  "product": {
    "status": "clean",
    "hash": "9a71ff741e79"
  },
  "spec": {
    "status": "clean",
    "hash": "b12304405aa7"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "1b3269dd3cfe"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "ed335ccff40c"
  },
  "implement": {
    "status": "clean",
    "hash": "5bea51f256ff"
  },
  "qa": {
    "status": "clean",
    "hash": "46268614645c"
  },
  "review": {
    "status": "clean",
    "hash": "c28d0f95ad9e"
  },
  "deploy": {
    "status": "clean",
    "hash": "6ee201eb3b0f"
  }
}
```
