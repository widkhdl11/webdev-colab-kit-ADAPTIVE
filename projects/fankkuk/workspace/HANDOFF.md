# HANDOFF.md — 그래프 런타임 상태 (graph-stop.mjs 가 자동 갱신 — 손으로 편집 금지)

# 토폴로지는 루트 graph.mjs. 여기는 dirty/hash 상태만 담는다(학습·이유는 LESSONS/DECISIONS).
# 프론티어(지금 작업할 노드, 파생값): review

```json
{
  "product": {
    "status": "clean",
    "hash": "77e60baa0886"
  },
  "spec": {
    "status": "clean",
    "hash": "7162424baf9f"
  },
  "design": {
    "status": "clean",
    "hash": null
  },
  "design/page-designer": {
    "status": "clean",
    "hash": "3867d5b97f49"
  },
  "design/schema-designer": {
    "status": "clean",
    "hash": "f216410aeaa2"
  },
  "implement": {
    "status": "clean",
    "hash": "9d615918b366"
  },
  "qa": {
    "status": "clean",
    "hash": "016350421889"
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
