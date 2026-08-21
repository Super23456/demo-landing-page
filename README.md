# Deployment Control Room — DevOps Landing Page

Landing page สาธิตสำหรับอธิบาย **DevOps toolchain** และ **roadmap** ให้ทีมและผู้บริหารเห็นภาพเดียวกัน
เป็น static site ล้วน (HTML + CSS + JS ไม่มี framework, ไม่มี build step ฝั่ง JS) และ build เป็น Docker image ได้ทันที

```bash
docker compose up -d --build   # → http://localhost:8080
```

## เนื้อหาในหน้าเว็บ

| ส่วน | สิ่งที่อธิบาย |
|------|----------------|
| Pipeline | 8 สเตจ Plan → Code → Build → Test → Release → Deploy → Operate → Monitor พร้อมเครื่องมือของแต่ละสเตจ |
| Toolchain | เครื่องมือ 7 กลุ่ม (source, CI, containers, IaC, delivery, observability, security) พร้อมเหตุผลที่เลือก |
| Roadmap | 4 เฟส 12 เดือน แต่ละเฟสมี deliverables และ KPI ที่วัดได้ |
| Metrics | DORA 4 ตัว — deployment frequency, lead time, change failure rate, time to restore |
| Quickstart | คำสั่ง Docker และสิ่งที่อยู่ใน image |

> ตัวเลขทั้งหมดในหน้าเว็บเป็นข้อมูลสาธิต ไม่ใช่ข้อมูลจริงของระบบใด

## โครงสร้างโปรเจกต์

```
.
├── site/                         # ทุกอย่างที่ถูกเสิร์ฟ
│   ├── index.html
│   └── assets/
│       ├── css/tokens.css        # design tokens (สี, typography, spacing, motion)
│       ├── css/base.css          # reset, layout, top bar, hero, footer
│       ├── css/components.css    # pipeline rail, bento, roadmap, DORA, terminal
│       └── js/main.js            # theme toggle, scroll reveal, tabs, copy
├── docker/
│   ├── nginx.conf                # config เต็มสำหรับ container ที่รันแบบ non-root
│   └── security-headers.conf     # CSP, HSTS, nosniff, frame-options, referrer-policy
├── Dockerfile                    # multi-stage: เตรียม asset → nginx alpine
├── docker-compose.yml            # read-only rootfs, cap_drop ALL, resource limit
└── .github/workflows/ci.yml      # build → trivy scan → smoke test → push GHCR
```

## การรัน

### Docker Compose (แนะนำ)

```bash
docker compose up -d --build
docker compose ps          # ต้องขึ้น (healthy)
docker compose logs -f
docker compose down
```

### Docker อย่างเดียว

```bash
docker build -t devops-landing:1.0.0 .
docker run --rm -p 8080:8080 \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges:true \
  devops-landing:1.0.0
```

### แก้เนื้อหาแบบไม่ต้อง build ใหม่

ระหว่างแก้ข้อความ mount โฟลเดอร์ `site/` ทับเข้าไปได้เลย:

```bash
docker run --rm -p 8080:8080 -v "$PWD/site:/usr/share/nginx/html:ro" devops-landing:1.0.0
```

หมายเหตุ: โหมดนี้จะไม่มีไฟล์ `.gz` ที่สร้างตอน build จึงกลับไปใช้ gzip แบบ on-the-fly

## สิ่งที่อยู่ใน image

- **Base** — `nginx:1.29-alpine` ขนาดรวมประมาณ 93 MB ไม่มีเครื่องมือของขั้น build ติดมาใน layer สุดท้าย
- **Non-root** — รันด้วย uid 101 และเปิดพอร์ต **8080** ที่ไม่ต้องใช้ `CAP_NET_BIND_SERVICE`
- **Read-only friendly** — path ที่ต้องเขียนได้ทั้งหมด (pid, temp) ชี้ไปที่ `/tmp` จึงรันคู่กับ `--read-only` ได้
- **Healthcheck** — `HEALTHCHECK` ยิงไปที่ `/healthz` ทุก 30 วินาที ใช้เป็น readiness/liveness probe ต่อได้
- **Pre-compressed** — `.html/.css/.js/.svg` ถูก gzip ตั้งแต่ตอน build แล้วเสิร์ฟผ่าน `gzip_static`
- **Cache policy** — asset cache 30 วัน, `index.html` เป็น `no-cache` เสมอ

### Security headers

ตั้งจากฝั่ง nginx ใน [`docker/security-headers.conf`](docker/security-headers.conf) — CSP, HSTS,
`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`

CSP อนุญาต external origin แค่ Google Fonts เท่านั้น ถ้าเพิ่ม script หรือ CDN ตัวใหม่ ต้องแก้ไฟล์นี้ด้วย
ส่วน HSTS จะมีผลจริงเมื่อเสิร์ฟผ่าน TLS (หลัง ingress หรือ reverse proxy) เท่านั้น

ตรวจ header ได้ด้วย:

```bash
curl -sS -D - -o /dev/null http://localhost:8080/
```

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) ทำ 3 อย่างในทุก PR:

1. build image ด้วย Buildx (ใช้ GitHub Actions cache)
2. สแกนด้วย Trivy — พัง build ถ้าเจอ CRITICAL/HIGH ที่มี fix แล้ว
3. รัน container จริงแล้ว smoke test: `/healthz`, หน้าแรก, asset, security header และการบล็อก dotfile

เมื่อ merge เข้า `main` จะ build multi-arch (amd64 + arm64) แล้ว push ขึ้น GHCR

## ปรับให้เป็นของทีมคุณ

| อยากเปลี่ยน | แก้ที่ |
|--------------|--------|
| สี / ฟอนต์ / จังหวะ motion | `site/assets/css/tokens.css` |
| ข้อความทุกส่วน | `site/index.html` |
| สเตจใน pipeline | บล็อก `<article class="stage">` ใน `index.html` |
| เฟสของ roadmap | บล็อก `<article class="phase">` ใน `index.html` |
| พอร์ต | `docker/nginx.conf` (`listen`) และ `docker-compose.yml` |
| นโยบาย cache / header | `docker/nginx.conf`, `docker/security-headers.conf` |

## Accessibility และ performance

- semantic HTML (`header`/`nav`/`main`/`section`/`footer`), skip link, `aria-*` ครบใน component ที่โต้ตอบได้
- ทุก animation เคารพ `prefers-reduced-motion` และเคลื่อนเฉพาะ `transform`/`opacity`
- ไม่มี tracking script, ไม่มี dependency ภายนอกนอกจากไฟล์ฟอนต์
- JS ทั้งหมด ~7 KB ก่อน gzip และหน้าเว็บใช้งานได้แม้ JS ถูกบล็อก

## License

MIT — ดู [LICENSE](LICENSE)
