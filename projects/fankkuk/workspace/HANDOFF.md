# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): deploy

```json
{
  "product": {
    "status": "clean",
    "hash": "12eadde7f0db"
  },
  "spec": {
    "status": "clean",
    "hash": "9fe11b769134"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "be67e563809c"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "e21de8b43b9e"
  },
  "implement": {
    "status": "clean",
    "hash": "bcc18a231101"
  },
  "qa": {
    "status": "clean",
    "hash": "a5cd8b746019"
  },
  "review": {
    "status": "clean",
    "hash": "8598081fcc5e"
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
