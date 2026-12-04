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
    "hash": "23cce65e882a"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "c35c9f57ff2f"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "99ef846e8e75"
  },
  "implement": {
    "status": "clean",
    "hash": "04e9a9dba231"
  },
  "qa": {
    "status": "clean",
    "hash": "50fe10d82f19"
  },
  "review": {
    "status": "clean",
    "hash": "dd00e3b1b37c"
  },
  "deploy": {
    "status": "dirty",
    "hash": null
  }
}
```
