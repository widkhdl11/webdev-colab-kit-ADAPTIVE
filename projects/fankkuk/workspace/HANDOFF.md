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
    "hash": "b6b8f9ee60a8"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "303b35b6caf4"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "3b378965d73b"
  },
  "implement": {
    "status": "clean",
    "hash": "904b31dc935f"
  },
  "qa": {
    "status": "clean",
    "hash": "796763c08b36"
  },
  "review": {
    "status": "clean",
    "hash": "e7a5fa2c5c9f"
  },
  "deploy": {
    "status": "clean",
    "hash": "4cbf19555f39"
  }
}
```
