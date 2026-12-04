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
    "hash": "afb44f395fa5"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "3b81dc795e77"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "e21de8b43b9e"
  },
  "implement": {
    "status": "clean",
    "hash": "1209938a065b"
  },
  "qa": {
    "status": "clean",
    "hash": "68b4b9fe7af5"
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
