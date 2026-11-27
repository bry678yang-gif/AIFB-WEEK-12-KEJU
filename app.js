/* ============ Utilitas dasar ============ */
const $ = (s) => document.querySelector(s);
const STORE = "bizgen_state_v1";
const SYSTEM = "Kamu adalah konsultan bisnis senior di Indonesia. Jawab dalam Bahasa Indonesia yang formal dan jelas, gunakan format markdown dengan tabel bila perlu, dan tulis nominal dalam Rupiah.";
const rp = (n) => "Rp " + Math.round(n).toLocaleString("id-ID");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const md = (t) => marked.parse(t || "*Fase ini belum dikerjakan.*");

let state = JSON.parse(localStorage.getItem(STORE)) || { in: {}, out: {}, prompts: {}, comps: [], fin: null, logo: "" };
let cur = 0;
const save = () => localStorage.setItem(STORE, JSON.stringify(state));
const val = (k) => state.in[k] || "-";
const num = (k) => parseFloat(state.in[k]) || 0;

// Mengunduh teks sebagai file
function download(name, text, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
}

// Memanggil model AI lewat OpenRouter
async function ask(prompt) {
  if (!CONFIG.API_KEY || CONFIG.API_KEY.startsWith("ISI")) throw new Error("API key belum diisi. Masukkan OpenRouter API key ke file API.Key lalu jalankan ulang server.");
  const res = await fetch(CONFIG.API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${CONFIG.API_KEY}`, "X-Title": "AI Business Generator" },
    body: JSON.stringify({ model: CONFIG.MODEL, messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }] })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || `Error ${res.status}`);
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Respons AI kosong, silakan coba lagi");
  return text;
}

// Ringkasan hasil fase sebelumnya agar AI konsisten antar fase
function context() {
  const prev = PHASES.filter((p) => state.out[p.id]).map((p) => `## ${p.name}\n${state.out[p.id].slice(0, 1200)}`).join("\n\n");
  return `Bisnis terpilih: ${val("chosen")}\nAlasan: ${val("why")}\nLokasi: ${val("location")}\n\nHasil fase sebelumnya:\n${prev || "-"}\n\n`;
}

/* ============ Fase 2: kompetitor ============ */
const compsCSV = () =>
  ["nama,rating,jumlah_review,alamat,kisaran_harga", ...state.comps.map((c) => [c.name, c.rating, c.reviews, c.addr, c.price].map((v) => `"${v}"`).join(","))].join("\n");

const compTable = () =>
  state.comps.length
    ? `<table class="tbl"><tr><th>Nama</th><th>Rating</th><th>Review</th><th>Alamat</th><th>Harga</th></tr>${state.comps
        .map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.rating)}</td><td>${esc(c.reviews)}</td><td>${esc(c.addr)}</td><td>${esc(c.price)}</td></tr>`).join("")}</table>`
    : "<p class='mut'>Belum ada data kompetitor.</p>";

function renderComps() {
  $("#ctable").innerHTML = compTable();
  $("#ctable").querySelectorAll("tr").forEach((tr, i) => {
    if (i === 0) return tr.insertAdjacentHTML("beforeend", "<th></th>");
    tr.insertAdjacentHTML("beforeend", `<td><button class="ghost" data-del="${i - 1}">Hapus</button></td>`);
  });
}

/* ============ Fase 5: perhitungan keuangan ============ */
function calcFinance() {
  const inv = num("invest"), g = num("growth") / 100;
  const rm = Math.pow(1 + num("rate") / 100, 1 / 12) - 1; // diskonto bulanan dari tingkat tahunan
  const base = num("customers") * num("spend") * num("days");
  let cum = -inv, npv = -inv, payback = null;
  const rows = [];
  for (let m = 1; m <= 36; m++) {
    const rev = base * Math.pow(1 + g, Math.min(m - 1, 12)); // pertumbuhan hanya 12 bulan pertama
    const cogs = (rev * num("cogs")) / 100;
    const fixed = num("rent") + num("salary") + num("util");
    const net = rev - cogs - fixed;
    cum += net;
    npv += net / Math.pow(1 + rm, m);
    if (payback === null && cum >= 0) payback = m;
    rows.push({ m, rev, cogs, fixed, net, cum });
  }
  return { inv, npv, payback, rows };
}

function finHTML(f) {
  if (!f) return "<p class='mut'>Belum dihitung.</p>";
  return `<div class="kpi"><div>NPV<b>${rp(f.npv)}</b></div><div>Payback period<b>${f.payback ? "Bulan ke-" + f.payback : "Lebih dari 36 bulan"}</b></div><div>Investasi awal<b>${rp(f.inv)}</b></div></div>
  <div class="scroll"><table class="tbl"><tr><th>Bulan</th><th>Pendapatan</th><th>HPP</th><th>Biaya tetap</th><th>Arus kas bersih</th><th>Kumulatif</th></tr>
  ${f.rows.map((r) => `<tr><td>${r.m}</td><td>${rp(r.rev)}</td><td>${rp(r.cogs)}</td><td>${rp(r.fixed)}</td><td>${rp(r.net)}</td><td>${rp(r.cum)}</td></tr>`).join("")}</table></div>`;
}

/* ============ Definisi 9 fase ============ */
const f = (k, l, ph = "", o = {}) => ({ k, l, ph, ...o });

const PHASES = [
  {
    id: "p1", name: "Ideation", desc: "AI menyarankan ide bisnis. Pilih satu, lalu generate ulang untuk mendapat deskripsi bisnis.",
    fields: [
      f("budget", "Budget modal", "Rp 50-100 juta"), f("sector", "Bidang minat", "F&B atau retail"),
      f("location", "Kota atau area", "Surabaya"), f("interest", "Pengalaman atau hobi", "Keluarga punya usaha katering"),
      f("chosen", "Bisnis yang dipilih (isi setelah melihat ide)", "Kedai kopi specialty"),
      f("why", "Alasan memilih", "Saya paham produknya dan pasarnya dekat kampus", { t: "area", full: 1 })
    ],
    prompt: () => state.in.chosen
      ? `Ide awal dari AI:\n${state.out.p1 || "-"}\n\nSaya memilih bisnis: ${val("chosen")} di ${val("location")} dengan budget ${val("budget")}. Alasan: ${val("why")}.\nTulis Business Description yang mencakup: konsep bisnis, produk dan layanan, masalah yang diselesaikan, target pasar, keunggulan, dan estimasi biaya awal.`
      : `Saya punya budget ${val("budget")}, tertarik pada ${val("sector")}, berlokasi di ${val("location")}. Pengalaman atau hobi: ${val("interest")}.\nSarankan 3 ide bisnis dengan kelebihan, kekurangan, dan estimasi biaya awal. Sertakan tabel perbandingan dan rekomendasi.`
  },
  {
    id: "p2", name: "Market", desc: "Catat 5 sampai 10 kompetitor dari Google Maps, lalu AI menganalisis kepadatan, rating, dan celah pasar.",
    extra: () => `<div class="card"><h3>Papan kompetitor</h3>
      <div class="row" style="margin-bottom:12px"><input id="mapq" style="flex:1;min-width:200px" placeholder="Kata kunci pencarian" value="${esc((state.in.chosen || "") + " " + (state.in.location || ""))}"><button id="maps" class="ghost">Buka Google Maps</button></div>
      <div class="grid">${["name:Nama", "rating:Rating", "reviews:Jumlah review", "addr:Alamat", "price:Kisaran harga"].map((x) => `<div><label>${x.split(":")[1]}</label><input id="c_${x.split(":")[0]}"></div>`).join("")}</div>
      <div class="row" style="margin-top:12px"><button id="addc">Tambah kompetitor</button><button id="csv" class="ghost">Ekspor CSV</button></div>
      <div id="ctable" class="scroll"></div></div>`,
    bind() {
      $("#maps").onclick = () => window.open("https://www.google.com/maps/search/" + encodeURIComponent($("#mapq").value), "_blank");
      $("#addc").onclick = () => {
        const c = Object.fromEntries(["name", "rating", "reviews", "addr", "price"].map((k) => [k, $("#c_" + k).value.trim()]));
        if (!c.name) return alert("Nama kompetitor wajib diisi.");
        state.comps.push(c); save(); renderComps();
        ["name", "rating", "reviews", "addr", "price"].forEach((k) => ($("#c_" + k).value = ""));
      };
      $("#ctable").onclick = (e) => { if (e.target.dataset.del) { state.comps.splice(+e.target.dataset.del, 1); save(); renderComps(); } };
      $("#csv").onclick = () => download("competitor-board.csv", compsCSV(), "text/csv");
      renderComps();
    },
    prompt: () => `${context()}Data kompetitor (CSV):\n${compsCSV()}\n\nAnalisis: kepadatan kompetitor, rata-rata rating, celah harga, peluang pasar, dan posisi yang disarankan untuk bisnis saya. Sertakan tabel ringkasan.`
  },
  {
    id: "p3", name: "Location", desc: "Bandingkan 2 sampai 3 area berdasarkan sewa dan jumlah kompetitor.",
    fields: [1, 2, 3].flatMap((i) => [f("loc" + i, `Area ${i}`, "Tunjungan Plaza"), f("rent" + i, `Sewa area ${i} (Rp per bulan)`, "15000000"), f("traffic" + i, `Perkiraan keramaian area ${i}`, "Ramai saat makan siang")]),
    prompt: () => `${context()}Data kompetitor:\n${compsCSV()}\n\nBandingkan lokasi berikut:\n${[1, 2, 3].map((i) => `- ${val("loc" + i)}: sewa ${val("rent" + i)} per bulan, keramaian: ${val("traffic" + i)}`).join("\n")}\n\nBerdasarkan sewa, jumlah kompetitor, dan potensi pejalan kaki, tentukan lokasi terbaik. Berikan tabel skor per kriteria dan alasan pilihan.`
  },
  {
    id: "p4", name: "Customer", desc: "Tempel 15 sampai 20 ulasan dari tiap kompetitor teratas, lalu AI membuat persona pelanggan.",
    fields: [f("reviews", "Ulasan pelanggan kompetitor (tempel di sini)", "Tempel ulasan Google Maps...", { t: "area", full: 1, rows: 10 })],
    prompt: () => `${context()}Ulasan pelanggan kompetitor:\n${val("reviews")}\n\nAnalisis ulasan tersebut: keluhan umum (yang harus diperbaiki), hal yang disukai pelanggan (yang perlu ditiru), sensitivitas harga dan kisaran harga yang disarankan, serta perkiraan demografi. Tutup dengan 2 persona pelanggan lengkap (nama, usia, pekerjaan, kebiasaan, kebutuhan, keluhan).`
  },
  {
    id: "p5", name: "Financial", desc: "Hitung NPV, payback period, dan arus kas 36 bulan secara otomatis, lalu AI menafsirkan hasilnya.",
    fields: [
      f("invest", "Investasi awal (Rp)", "75000000"), f("customers", "Pelanggan per hari", "60"), f("spend", "Rata-rata belanja (Rp)", "35000"), f("days", "Hari buka per bulan", "", { d: "26" }),
      f("cogs", "HPP (% dari pendapatan)", "", { d: "40" }), f("rent", "Sewa per bulan (Rp)", "15000000"), f("salary", "Gaji per bulan (Rp)", "12000000"), f("util", "Listrik, air, lain-lain (Rp)", "3000000"),
      f("growth", "Pertumbuhan per bulan (%)", "", { d: "5" }), f("rate", "Diskonto tahunan (%)", "", { d: "10" })
    ],
    extra: () => `<div class="card"><h3>Hasil perhitungan</h3><button id="calc">Hitung NPV dan arus kas</button><div id="finBox">${finHTML(state.fin)}</div><p class="mut">Pertumbuhan pendapatan berlaku 12 bulan pertama, setelah itu stabil.</p></div>`,
    bind() {
      $("#calc").onclick = () => {
        if (!num("invest") || !num("customers") || !num("spend")) return alert("Isi minimal investasi awal, pelanggan per hari, dan rata-rata belanja.");
        state.fin = calcFinance(); save(); $("#finBox").innerHTML = finHTML(state.fin);
      };
    },
    prompt: () => {
      state.fin = calcFinance(); save();
      const fin = state.fin, yr = (a, b) => fin.rows.slice(a, b).reduce((s, r) => s + r.net, 0);
      return `${context()}Asumsi: investasi ${rp(fin.inv)}, ${val("customers")} pelanggan per hari, belanja ${rp(num("spend"))}, ${val("days")} hari per bulan, HPP ${val("cogs")}%, sewa ${rp(num("rent"))}, gaji ${rp(num("salary"))}, utilitas ${rp(num("util"))}, pertumbuhan ${val("growth")}% per bulan selama 12 bulan, diskonto ${val("rate")}% per tahun.\nHasil perhitungan sistem: NPV ${rp(fin.npv)}, payback ${fin.payback ? "bulan ke-" + fin.payback : "lebih dari 36 bulan"}, arus kas bersih tahun 1 ${rp(yr(0, 12))}, tahun 2 ${rp(yr(12, 24))}, tahun 3 ${rp(yr(24, 36))}.\n\nTulis interpretasi: tampilkan rumus NPV dan payback period, jelaskan apakah bisnis layak, buat skenario pesimis (pendapatan turun 30%) dan optimis, lalu berikan rekomendasi.`;
    }
  },
  {
    id: "p6", name: "Branding", desc: "AI membuat nama, alasan pemilihan, dan logo SVG. Untuk logo bergambar, gunakan Ideogram atau Canva dengan prompt dari AI.",
    fields: [f("brand", "Nama bisnis terpilih (isi setelah melihat usulan)", "Kopi Tenggilis"), f("style", "Gaya visual", "Minimalis, hangat"), f("colors", "Warna utama", "Hijau tua dan emas")],
    extra: () => `<div class="card"><h3>Logo</h3><div class="row"><button id="logoBtn">Buat logo SVG dengan AI</button><button id="logoDl" class="ghost">Unduh SVG</button><a href="https://ideogram.ai" target="_blank">Ideogram</a><a href="https://www.canva.com" target="_blank">Canva</a><span id="logoSt"></span></div><div id="logoBox" class="logo md">${state.logo}</div></div>`,
    bind() {
      $("#logoDl").onclick = () => state.logo && download("logo.svg", state.logo, "image/svg+xml");
      $("#logoBtn").onclick = async () => {
        $("#logoBtn").disabled = true; $("#logoSt").textContent = "AI sedang membuat logo...";
        try {
          const raw = await ask(`Buat logo minimalis flat untuk bisnis "${val("brand") !== "-" ? val("brand") : val("chosen")}", gaya ${val("style")}, warna ${val("colors")}. Kembalikan HANYA kode SVG valid dengan viewBox="0 0 200 200", latar putih, tanpa penjelasan dan tanpa blok markdown.`);
          const svg = raw.match(/<svg[\s\S]*<\/svg>/i);
          if (!svg) throw new Error("AI tidak mengembalikan SVG, silakan coba lagi");
          state.logo = svg[0].replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+="[^"]*"/gi, ""); // buang skrip demi keamanan
          save(); $("#logoBox").innerHTML = state.logo; $("#logoSt").textContent = "Selesai";
        } catch (e) { $("#logoSt").textContent = e.message; $("#logoSt").className = "err"; }
        $("#logoBtn").disabled = false;
      };
    },
    prompt: () => `${context()}Gaya: ${val("style")}. Warna: ${val("colors")}.\nBerikan: (1) 5 usulan nama bisnis beserta tagline dan alasan, (2) rekomendasi nama terbaik, (3) panduan identitas merek (palet warna dengan kode hex, tipografi, karakter merek), (4) satu prompt bahasa Inggris siap pakai untuk membuat logo di Ideogram.ai.`
  },
  {
    id: "p7", name: "Marketing", desc: "Rencana pemasaran 3 bulan lengkap dengan kalender konten.",
    fields: [f("mkbudget", "Budget pemasaran per bulan", "Rp 5 juta"), f("channels", "Kanal yang diinginkan", "Instagram, TikTok, WhatsApp")],
    prompt: () => `${context()}Buat rencana pemasaran 3 bulan (Bulan 1 peluncuran, Bulan 2 membangun awareness, Bulan 3 optimasi dan retensi). Budget ${val("mkbudget")} per bulan. Kanal: ${val("channels")}. Fokus pada media sosial dan komunitas lokal. Sertakan rincian alokasi budget, KPI, dan kalender konten mingguan dalam tabel.`
  },
  {
    id: "p8", name: "Risk", desc: "Identifikasi risiko, nilai kemungkinan dan dampaknya, lalu susun mitigasi.",
    fields: [f("risknote", "Kekhawatiran khusus (opsional)", "Pemasok bahan baku sering naik harga", { t: "area", full: 1 })],
    prompt: () => `${context()}Hasil keuangan: ${state.fin ? `NPV ${rp(state.fin.npv)}, payback bulan ke-${state.fin.payback || ">36"}` : "belum dihitung"}. Kekhawatiran pengguna: ${val("risknote")}.\nBuat tabel penilaian risiko untuk: kompetisi, arus kas (pendapatan 30% di bawah proyeksi), rantai pasok, regulasi (izin dan kesehatan), dan permintaan pasar. Kolom: risiko, kemungkinan (tinggi/sedang/rendah), dampak (tinggi/sedang/rendah), mitigasi.`
  },
  {
    id: "p9", name: "Compile", desc: "Tulis Executive Summary paling akhir, lalu simpan proposal sebagai PDF lewat tombol cetak.", rerender: true,
    extra: () => `<div class="card"><h3>Kelengkapan fase</h3><ul class="check">${PHASES.slice(0, 8).map((p, i) => `<li>${state.out[p.id] ? "✓" : "✗"} Fase ${i + 1}: ${p.name}</li>`).join("")}</ul>
      <div class="row" style="margin-top:12px"><button id="print">Cetak atau simpan PDF</button><span class="mut">Pada jendela cetak, pilih "Save as PDF". Minimal 15 halaman untuk pengumpulan Week 14.</span></div></div>`,
    bind() { $("#print").onclick = () => window.print(); },
    after: () => `<div class="card" id="proposal">${buildProposal()}</div>`,
    prompt: () => `${context()}Tulis Executive Summary satu halaman untuk proposal bisnis ini: latar belakang, solusi, pasar dan lokasi, keuangan (NPV dan payback), strategi pemasaran, risiko utama, dan ajakan berinvestasi. Gunakan gaya pitch kepada investor.`
  }
];

// Menerapkan nilai bawaan pada kolom yang punya default
PHASES.forEach((p) => (p.fields || []).forEach((x) => { if (x.d !== undefined && state.in[x.k] === undefined) state.in[x.k] = x.d; }));

/* ============ Fase 9: penyusunan proposal ============ */
function buildProposal() {
  const name = state.in.brand || state.in.chosen || "Proposal Bisnis";
  const prompts = PHASES.filter((p) => state.prompts[p.id]).map((p) => `<h4>${p.name}</h4><pre>${esc(state.prompts[p.id])}</pre>`).join("");
  const sec = [
    ["1. Executive Summary", md(state.out.p9)],
    ["2. Business Description", md(state.out.p1)],
    ["3. Market Analysis", compTable() + md(state.out.p2)],
    ["4. Location Analysis", md(state.out.p3)],
    ["5. Customer Profile", md(state.out.p4)],
    ["6. Financial Projection", md(state.out.p5) + finHTML(state.fin)],
    ["7. Branding", `<div class="logo">${state.logo}</div>` + md(state.out.p6)],
    ["8. Marketing Plan", md(state.out.p7)],
    ["9. Risk Assessment", md(state.out.p8)],
    ["10. Appendix", `<h3>Data kompetitor</h3>${compTable()}<h3>Prompt AI yang digunakan</h3>${prompts}`]
  ];
  return `<h1 class="ptitle">${esc(name)}</h1><p>Proposal bisnis berbasis AI</p>` + sec.map(([t, c]) => `<h2>${t}</h2>${c}`).join("");
}

/* ============ Antarmuka ============ */
function render() {
  const p = PHASES[cur];
  $("#title").textContent = `Fase ${cur + 1}: ${p.name}`;
  $("#desc").textContent = p.desc;
  $("#nav").innerHTML = PHASES.map((x, i) => `<button data-i="${i}" class="${i === cur ? "on" : ""} ${state.out[x.id] ? "done" : ""}"><b>${i + 1}</b>${x.name}</button>`).join("");

  const fields = (p.fields || []).map((x) => `<div class="${x.full ? "full" : ""}"><label>${x.l}</label>${x.t === "area"
    ? `<textarea data-k="${x.k}" rows="${x.rows || 4}" placeholder="${esc(x.ph)}">${esc(state.in[x.k])}</textarea>`
    : `<input data-k="${x.k}" placeholder="${esc(x.ph)}" value="${esc(state.in[x.k])}">`}</div>`).join("");

  $("#view").innerHTML = (fields ? `<div class="card"><div class="grid">${fields}</div></div>` : "") + (p.extra ? p.extra() : "") +
    `<div class="card"><div class="row"><button id="gen">${state.out[p.id] ? "Generate ulang dengan AI" : "Generate dengan AI"}</button><span id="status"></span></div><div id="out" class="md">${state.out[p.id] ? md(state.out[p.id]) : ""}</div></div>` + (p.after ? p.after() : "");

  document.querySelectorAll("[data-k]").forEach((el) => (el.oninput = () => { state.in[el.dataset.k] = el.value; save(); }));
  p.bind && p.bind();
  $("#gen").onclick = generate;
}

async function generate() {
  const p = PHASES[cur], btn = $("#gen"), st = $("#status");
  btn.disabled = true; st.className = ""; st.textContent = "AI sedang bekerja, mohon tunggu...";
  try {
    const prompt = p.prompt();
    state.prompts[p.id] = prompt;
    state.out[p.id] = await ask(prompt);
    save();
    if (p.rerender) return render();
    $("#out").innerHTML = md(state.out[p.id]);
    btn.textContent = "Generate ulang dengan AI"; st.textContent = "Selesai";
    document.querySelector(`#nav button[data-i="${cur}"]`).classList.add("done");
  } catch (e) { st.className = "err"; st.textContent = e.message; }
  btn.disabled = false;
}

$("#nav").onclick = (e) => { const b = e.target.closest("button"); if (b) { cur = +b.dataset.i; render(); window.scrollTo(0, 0); } };
$("#reset").onclick = () => { if (confirm("Hapus semua data proyek?")) { localStorage.removeItem(STORE); location.reload(); } };
render();
