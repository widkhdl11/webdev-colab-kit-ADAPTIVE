# 서명 게이트웨이 (sign.fankkuk.com)

고정 IP 서버에서 두 가지 일을 한다.

1. **카카오 인증서 전자서명** — 딜러사(드림시큐리티)는 등록된 IP 에서 온 요청만 받으므로, Vercel(IP 가 바뀜)이 직접 부르지 않고
   이 서버를 거친다(승인 서명 스펙 INV-S10).
2. **주소 열기(송장 출력)** — 크리에이터 주소를 여는 유일한 곳이다(주소 보호 스펙 「복호화 함수」). 판정 코드는 앱의 송장 출력 함수를
   그대로 묶어 온 `dist/decryptor.mjs` 이고, 키 풀기만 KMS 가 한다. KMS 는 이 서버 IP 에서만 풀린다(키 정책).

```
Vercel 앱 서버 ──(HTTPS + 게이트웨이 토큰)──▶ 이 서버 ──(HTTPS, 허용 목록)──▶ 드림시큐리티 간편인증(ez-iok.com) / 카카오 OCSP / 서울 KMS / 이 프로젝트 DB
```

- 드림시큐리티·카카오·KMS 키, 복호화 전용 DB 토큰, 대표 ID 는 이 서버의 환경 변수 파일(`/etc/sign-gateway/` 아래)에만 있다. Vercel·저장소에는 없다.
  Vercel 에는 `SIGN_GATEWAY_URL`(`https://sign.fankkuk.com`)과 이 서버를 부를 토큰 `SIGN_GATEWAY_TOKEN` 만 넣는다.
- 서명 쪽은 외부 도움 프로그램(npm 패키지)이 없다 — 전자서명문(PKCS#7)·인증서·OCSP 도 직접 연다(`lib/der.cjs`·`lib/signed-data.cjs`). 드림시큐리티 연동 모듈 하나만 딜러사 파일이다(아래). 송장 출력 쪽 묶음에는 앱이 쓰는 supabase-js·zod 가 들어 있다. Node 20 이상.

## 요청 형식

| 요청 | 본문 | 응답 |
|---|---|---|
| `GET /healthz` (토큰 없음) | — | `{ ok: true }` — 어댑터 준비 여부는 로그(`journalctl`) 첫 줄에 |
| `POST /v1/sign/requests` | `{ requestId, plaintext(1024자 이하), requestMessage(1~40자), purpose, signer }` — `purpose` 는 `link`·`approval`·`address`(없거나 다르면 400 `invalid_purpose`). `approval`·`address` 는 `signer.linkRequestId`·`signer.linkAttestation`(연결 도장)이 필요하다 | `201 { requestId, txId, expiresAt }` — `expiresAt` 은 요청 + 5분 · 연결 도장이 다르거나 없으면 드림시큐리티를 부르기 전에 409 `link_attestation_mismatch` |
| `POST /v1/sign/requests/:requestId/result` | `{ txId, plaintext }` | `200 { requestId, state }` — `pending`·`rejected`·`expired`, 또는 `signed` 이면 `method`(`kakao`·`fake`)·`signedPlaintext`·`signature`(전자서명문 base64)·`signedAt` 도. 요청 때 용도가 `link` 면 `linkAttestation`, `approval` 이면 `attestation` 이 붙는다(`address` 는 없음 · 요청을 기억하지 못하면(재시작) 없음) |

- 모든 `POST` 는 `Authorization: Bearer <토큰>` 이 있어야 한다. 없거나 틀리면 401.
- `signed` 는 이 서버가 서명 값을 직접 검증했고, 서명된 원문이 보낸 `plaintext` 와 바이트 단위로 같을 때만 나온다.
  원문이 다르면 409 `plaintext_mismatch`, 서명·인증서 검증 실패는 422 `signature_invalid`, 서명한 사람이 지정한 대상자가 아니면
  422 `signer_mismatch`. 앱 서버는 돌려받은 원문을 자기가 저장한 원문과 **다시** 대조한다.
- 응답에 서명자 식별값(CI 등)·인증서는 없다(승인 서명 INV-S12).
- 드림시큐리티 어댑터가 준비되지 않았으면(설정 칸·키 파일·연동 모듈·인증기관 인증서 중 빠진 것) 503 `adapter_not_ready`. 이유는 로그 첫 줄에.
  딜러사가 예상 밖의 코드를 주거나 연결이 안 되면 502 `upstream_error`(로그에 결과 코드만).
- 드림시큐리티 어댑터의 `signer` 는 `{ envelope, creatorId }` — 앱이 브라우저에서 봉인한 승인 서명 연결 정보(이름·생년월일·휴대폰)를 그대로,
  그리고 DB 가 그 요청의 크리에이터로 돌려준 ID. 게이트웨이가 KMS 로 열어 서명 대상을 지정한다. `creatorId` 는 필수이고 봉투 안의 것과 같아야 한다(없거나 다르면 400).
- 진행 중 거래는 메모리에만 5분 둔다. 서버를 다시 켜면 진행 중이던 거래의 결과는 `expired`.
- `SIGN_ADAPTER=test` 는 가짜 서명이고 `method: "fake"` 로 나온다. `signer` 에 `{ subjectId, outcome }` 을 넣어
  결과를 고를 수 있다(`signed`·`pending`·`rejected`·`expired`·`tampered`·`badsig`).

| 송장 출력 요청 | 본문 | 응답 |
|---|---|---|
| `POST /v1/invoice/label` | `{ qr, accessToken }` | 앱의 송장 출력 함수와 같은 꼴 — `printed`(송장번호·라벨 다섯 칸)·`denied`(사유)·`unauthenticated`·`not_found`·`no_address`·`failed` |
| `POST /v1/invoice/return-label` | `{ qr, accessToken }` | 반송 송장 — 위와 같고 `no_address` 대신 `not_linked` |

- `accessToken` 은 대표의 로그인 토큰이다. 주소를 열 자격은 이것이 정한다(INV-P8) — 게이트웨이 토큰은 「이 앱 서버가 보냈다」만 증명한다.
- 판정(대표·서명 재검증·주문번호·검수 단계·상자당 3회·열람 기록)은 묶음 안의 앱 코드가 한다. 로그에는 경로·상태 코드만 남는다.
- kakao 서명 주문은 저장된 서명값(전자서명문)을 송장 출력 때 다시 검증한다 — 체인(`DREAM_CA_FILE` 의 카카오 인증기관)·서명·폐기(OCSP)를 보고,
  감싼 틀을 벗긴 원문이 그 주문 서명 요청의 원문과 같을 때만 연다(`lib/stored-signature.mjs`). `DREAM_CA_FILE` 을 못 읽으면 kakao 서명 송장은 전부 거부(로그 셋째 줄).
- 가짜 서명 재검증은 `FANKKUK_TEST_SITE=1` 과 시험 사이트 주소(`APP_ORIGIN`)가 **둘 다** 이 서버 설정에 있을 때만 받는다.
  서버 설정의 `NODE_ENV` 와 상관없이 묶음에는 운영으로 넘긴다.
- 설정 칸이 비었거나 `dist/decryptor.mjs` 가 없으면 송장 출력만 503 `invoice_not_ready` 이고 서명 쪽은 그대로 돈다(로그 둘째 줄에 이유).

## 새 서버에 올리기

준비: Ubuntu 24.04 이상, 도메인 A 레코드가 그 서버 IP 를 가리킴, 보안 그룹 22(내 IP)·80·443 열림.

```bash
# 내 PC 에서 (projects/fankkuk 폴더)
node sign-gateway/scripts/build-decryptor.mjs        # 송장 출력 함수 묶음 → sign-gateway/dist/ (저장소에는 안 들어감)
scp -i <키.pem> -r sign-gateway ubuntu@<서버IP>:/tmp/sgw-new/
ssh -i <키.pem> ubuntu@<서버IP> 'sudo bash /tmp/sgw-new/sign-gateway/deploy/install.sh <도메인>'
```

설치 스크립트가 하는 일 — 여러 번 돌려도 되고, 이미 있는 환경 변수 파일·인증서는 건드리지 않는다.

1. `nodejs`·`certbot`·`ufw`·`unattended-upgrades` 설치, 보안 업데이트 자동 설치 켬
2. 스왑 1GB (512MB 급 서버에서 apt 가 메모리 부족으로 죽지 않게)
3. 서비스 계정 `sign-gateway`, 코드 `/opt/sign-gateway`
4. 환경 변수 파일 `/etc/sign-gateway/sign-gateway.env` — 처음이면 틀에서 만들고 `GATEWAY_TOKEN` 만 무작위로 채움
5. 방화벽: 들어오는 것은 22·443 만. 80 은 닫음
6. Let's Encrypt 인증서 — 받는 동안만 80 을 열었다 닫음. 갱신(`certbot.timer`, 하루 두 번 확인)도 같은 훅으로 80 을 그때만 엶
7. systemd 서비스 `sign-gateway` 시작, `https://<도메인>/healthz` 확인, 나가는 IP 출력

코드만 바꿔 다시 올릴 때도 같은 두 줄이다.

## 자주 쓰는 명령 (서버에서)

```bash
sudo nano /etc/sign-gateway/sign-gateway.env && sudo systemctl restart sign-gateway   # 값 채우고 재시작
sudo journalctl -u sign-gateway -n 50 --no-pager                                     # 로그 (원문·서명은 남기지 않음)
sudo grep '^GATEWAY_TOKEN=' /etc/sign-gateway/sign-gateway.env                        # Vercel 에 넣을 토큰 보기
sudo certbot renew --dry-run && sudo ufw status                                       # 갱신 리허설 → 80 이 다시 닫혔는지
sudo bash /opt/sign-gateway/scripts/kms-selftest.sh                                   # KMS 자체 시험 (아래)
sudo bash /opt/sign-gateway/scripts/rotate-token.sh start|finish|status               # 게이트웨이 토큰 교체 (아래)
sudo node /opt/sign-gateway/scripts/set-decrypt-db-key.mjs                            # 복호화 DB 토큰 넣기 (아래)
```

### KMS 자체 시험

서비스와 같은 계정·설정·네트워크 제한으로 두 가지를 본다. ① 공개키(`/etc/sign-gateway/sealing-public-key.pem`)로 RSA-OAEP SHA-256 으로
감싼 무작위 32바이트를 KMS 가 풀어 원문과 같은지 ② SHA-1 방식은 정책 조건에 막히는지. 실패하면 키 정책(IP·알고리즘 조건) →
IAM 정책(Resource 의 `key/`) 순으로 원인을 짚고, AWS 원문이 어느 정책을 가리키는지(resource-based / identity-based)도 적는다.
값 앞뒤에 자리표시 `__` 나 공백이 남은 칸은 칸 이름으로 알려 준다(값은 찍지 않는다).

### 게이트웨이 토큰 교체

`start` → 새 토큰이 `GATEWAY_TOKEN_NEXT` 에 생기고 옛 것·새 것 둘 다 통과 → 새 값을 Vercel `SIGN_GATEWAY_TOKEN` 에 넣고 재배포 →
`finish` → 새 것이 `GATEWAY_TOKEN` 으로 옮겨지고 옛 것은 401. 토큰 값은 화면에 찍지 않는다. 새 값 보기:
`sudo grep '^GATEWAY_TOKEN_NEXT=' /etc/sign-gateway/sign-gateway.env`

### 복호화 DB 토큰

Supabase 프로젝트의 JWT 비밀을 붙여 넣으면 복호화 전용 역할(`address_decryptor`) 토큰을 만들어 `DECRYPT_DB_KEY` 칸에 바로 넣는다.
비밀·토큰은 화면에 찍지 않는다. 유효 기간 365일. 그 DB 에 복호화 전용 역할이 있어야 한다(`supabase/manual/0008`~`0010`).

토큰 교체: 새 값을 `GATEWAY_TOKEN_NEXT` 에 넣고 재시작 → Vercel 을 새 값으로 바꿈 → `GATEWAY_TOKEN` 을 새 값으로 옮기고
`GATEWAY_TOKEN_NEXT` 를 비운 뒤 재시작.

## 밖으로 나가는 요청

- 허용 범위는 코드(`lib/config.mjs` 의 `ALLOWED_HOST_SUFFIXES`)에 박힌 `dreamsecurity.com`·`ez-iok.com`·`kakao.com` 아래뿐이다.
  환경 변수 `OUTBOUND_ALLOWED_HOSTS` 에는 그 안의 정확한 호스트 이름을 적는다. 범위 밖을 적으면 서버가 뜨지 않는다.
- https·443 포트만, IP 를 직접 적은 주소는 거부, DNS 가 내부망 주소(사설·루프백·169.254.x.x 등)로 풀리면 연결하지 않는다,
  리다이렉트는 따라가지 않는다.
- 서비스 설정으로 169.254.0.0/16·fd00:ec2::254(인스턴스 메타데이터)도 막혀 있다 — 코드와 별개로 한 겹 더.
- KMS·택배사를 이 서버에서 부르게 되면 그 도메인을 `ALLOWED_HOST_SUFFIXES` 에 더한다(코드 변경 = 리뷰 대상).

## KMS 키와 IAM 사용자

정책은 두 겹이다. 둘 다 붙여야 「이 서버의 IAM 사용자만, 이 서버 IP 에서만, 키 하나로 복호화」가 된다.

공개키는 콘솔에서 한 번 내려받아(키 → 공개 키 탭 → 다운로드) Vercel 환경 변수 `ADDRESS_SEALING_PUBLIC_KEY` 에 넣는다. 앱이 이미 그 값을 읽어 주소 입력 화면에 넘긴다. 그래서 게이트웨이에는 `kms:GetPublicKey` 도 없다.

| 파일 | 붙이는 곳 | 하는 일 |
|---|---|---|
| `deploy/kms-key-policy.json` | KMS 키의 키 정책 | 계정 관리자는 키를 **관리만**(켜고 끄기·정책 수정·삭제 예약) 하고 암복호화는 못 한다. 복호화는 `fankkuk-sign-gateway` 사용자만, 이 서버 IP 에서만, 브라우저와 같은 방식(RSA-OAEP SHA-256)으로만. 암호화 권한은 아무에게도 없다 — 브라우저가 공개키로 직접 감싼다. 기본 키 정책(계정 전체에 kms:* 위임)을 이것으로 **바꿔야** 앱 서버 등 다른 자격 증명이 키를 못 쓴다 |
| `deploy/kms-iam-policy.json` | IAM 사용자 `fankkuk-sign-gateway` | 그 사용자가 할 수 있는 일을 키 하나의 복호화로 묶는다. 키가 새어도 이 서버 IP 밖에서는 거부된다 |

`<계정ID-12자리>`·`<KMS키ID>` 를 실제 값으로 바꿔 붙여 넣는다. 서버 IP 가 바뀌면 두 파일 다 바꾼다.
키 정책은 사용자 이름(ARN)을 가리키므로 **IAM 사용자를 먼저** 만들어야 저장된다.

## 확인 도장 (`GATEWAY_ATTEST_KEY`, INV-P4 (a))

승인 서명 결과를 확인한 순간 이 비밀 값으로 (용도 approval · 서명 요청 ID · 원문 · 서명값)에 HMAC-SHA256 을 계산해 결과에 `attestation` 으로 붙인다(`lib/attestation.mjs`).
연결 서명(설정 연결·가입 3단계) 결과에는 같은 비밀 값으로 (용도 link · 크리에이터 ID · 연결 요청 ID · 봉투 해시)에 찍은 `linkAttestation` 을 붙이고, 앱이 연결 기록과 함께 저장한다. 승인·주소 등록 서명 요청 때 이 서버가 다시 계산해 맞을 때만 카카오톡을 보낸다(approval-signature INV-S16). 비밀 값이 없으면 모든 서명 요청이 503 이다.
앱은 승인 기록 옆 `approval_attestations` 에 저장하고, 송장 출력 때 이 서버가 다시 계산해 맞을 때만 주소를 연다.
값은 이 서버의 env 에만 둔다. 없으면 카카오 서명 요청은 503, 송장 출력은 카카오 기록을 거부한다(재시작 로그 `invoice kakao-signature-check=false`).
**한 번 정하면 바꾸지 않는다** — 바꾸면 그 전에 승인된 상자의 송장이 모두 거부된다.

## 시험

```bash
cd sign-gateway && node --test test/*.test.mjs
```

## 드림시큐리티 연동 모듈

연동 모듈은 저장소에 넣지 않는다(라이선스 미확인 — `.gitignore` 의 `lib/vendor/`). 간편인증-API 가이드 다운로드의
`eziokManager-Nodejs_1.0.7.zip` 안 `eziok_Key_Manager_v1.0.7.js` 를 **`sign-gateway/lib/vendor/eziok_Key_Manager.cjs`** 로 복사한다
(확장자를 `.cjs` 로 — CommonJS 모듈이다). 설치 스크립트가 `lib/` 를 통째로 올리므로 내 PC 의 그 자리에 두고 위 두 줄로 올리면 된다.
없으면 설치 스크립트가 경고하고, 서명 요청은 503 이다.

서버에 따로 둘 것 — 모두 `root:sign-gateway` `0640`:

| 파일 | 환경 변수 |
|---|---|
| 딜러사가 준 키 정보 파일(`eziok_keyInfo.dat`) | `DREAM_KEY_FILE` (비밀번호는 `DREAM_KEY_PASSWORD`) |
| (선택) 카카오 인증기관 인증서 PEM(여러 장이면 이어 붙임) | `DREAM_CA_FILE` — 출시 설정은 비움 |

검증 순서(`lib/adapters/dreamsecurity.cjs`): 결과의 거래 ID → 발급 시각 10분 → 결과에서 푼 이름·휴대폰·생년월일 = 요청 때 지정한 세 값(INV-S4, 대조 뒤 버림, CI 는 풀지 않음)
→ (가입 요청이면) 만 나이 → 전자서명문에서 원문을 꺼냄 → 감싼 틀을 벗긴 원문 = 그 거래 원문(INV-S2). 전자서명문 원본은 그대로 앱에 돌려줘 저장한다.
`DREAM_CA_FILE`(카카오 인증기관 인증서)은 선택이다. 비우면 서명 값·체인·폐기 확인을 하지 않는다(출시 설정 — 가이드 7.3, INV-S3).
적으면 그 확인까지 하고, OCSP 주소가 없거나 허용 목록 밖이거나 `http://` 이거나 응답이 안 오면 서명을 거부한다. 적었는데 읽지 못하면 준비 안 됨(503).
연동 모듈에서 쓰는 함수: keyInit·setSiteUrl·getServiceId·RSAEncrypt·RSAServerEncrypt·getResult·aesDecode. `aesDecode` 가 없는 판이면 준비 안 됨.
