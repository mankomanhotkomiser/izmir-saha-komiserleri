"use client"
import imageCompression from 'browser-image-compression';
import React, { useState, useEffect, Fragment } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { toPng } from 'html-to-image'
import RehberModal from '../components/RehberModal'
// @ts-ignore
// =========================================================================
// ⚙️ YÖNETİCİ AYARLARI
// =========================================================================
const TEST_MODU_MAZERET_SUREKLI_ACIK = true; 
// =========================================================================

const AMATOR_MERKEZ_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original";
const GELISIM_SOL_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original";
const GELISIM_SAG_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original"; 
const DERNEK_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original"; 

type EkranTuru = 'giris' | 'dashboard' | 'gorevKartlari' | 'skorRapor' | 'mazeretBildir' | 'bultenArama' | 'istatistiklerim' | 'bordrolarim' | 'evraklarim';

// 🔥 ACIKMAZSIZ TÜRKÇE ÇEVİRMEN MOTORU 🔥
const turkceBuyukHarf = (metin: any) => {
    if (!metin) return '';
    return String(metin)
        .replace(/i/g, 'İ')
        .replace(/ı/g, 'I')
        .replace(/ğ/g, 'Ğ')
        .replace(/ü/g, 'Ü')
        .replace(/ş/g, 'Ş')
        .replace(/ö/g, 'Ö')
        .replace(/ç/g, 'Ç')
        .toUpperCase();
}

const parseDetay = (raw: any) => {
    if (!raw) return {};
    let obj = raw;
    if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch(e) { return {}; } }
    if (typeof obj !== 'object' || obj === null) return {};
    return obj;
};

const getAnaKategori = (kategori: any) => {
      if (!kategori) return 'amator';
      const temizKat = turkceBuyukHarf(kategori).replace(/\s+/g, '');
      
      // TFF P.G.L her zaman Amatör/Geçiş kutusunda ve bordrosunda kalır
      if (temizKat.includes('P.G.L') || temizKat.includes('PGL') || temizKat.includes('PROFESYONELLİĞEGEÇİŞ') || temizKat.includes('BÖLGESEL') || temizKat === 'BAL') return 'amator';

      // Önce Kadın ve Gelişim liglerini süz
      if (temizKat.includes('KADIN') || temizKat.includes('KIZ')) return 'kadin';
      if (temizKat.includes('GELİŞİM') || temizKat.includes('AKADEMİ') || temizKat.includes('ELİT') || temizKat.includes('PAF') || temizKat.includes('TFFU')) return 'gelisim';
      
      // Sonra Profesyonelleri süz (AdminPage ile birebir aynı)
      if (!temizKat.includes('AMATÖR')) {
          if (temizKat.includes('SÜPERLİG') || 
              temizKat.includes('1.LİG') || 
              temizKat.includes('2.LİG') || 
              temizKat.includes('3.LİG') || 
              temizKat.includes('ZİRAAT') || 
              temizKat.includes('TÜRKİYEKUPASI') ||
              temizKat.includes('ZTK') ||
              temizKat.includes('TRENDYOL') ||
              temizKat.includes('NESİNE') ||
              temizKat.includes('TFFSÜPER')) {
              return 'profesyonel';
          }
      }
      
      return 'amator';
  }

  const raporTurunuBelirle = (kategori: any) => {
      const anaKat = getAnaKategori(kategori);
      if (anaKat === 'profesyonel') return 'yok';
      if (anaKat === 'gelisim' || anaKat === 'kadin') return 'gelisim';
      return 'amator'; 
  }

const detayliRaporGosterilirMi = (kategori: any) => {
    const katStr = turkceBuyukHarf(kategori);
    if (raporTurunuBelirle(kategori) === 'yok') return false; 
    if (katStr.includes('BAL') || katStr.includes('BÖLGESEL')) return false; 
    if (katStr.includes('PGL') || katStr.includes('P.G.L') || katStr.includes('PROFESYONELLİĞE GEÇİŞ')) return false;
    return true; 
};

const PGL_DENETCI_ISIMLERI_GLOBAL = [
    'SERVET KAYA',
    'SELÇUK SEZER',
    'VOLKAN KARACA AKDOĞAN',
    'ALİ DAĞÇEVİREN',
    'FIRAT GAZİLER',
    'SERHAT ÇÖLGEÇEN'
];

// 🔥 ÇELİK KASA KONTROL MOTORU (P.G.L DENETÇİSİ ASLA GİREMEZ, SAHA KOMİSERİ AMATÖR GİRER) 🔥
const isHakedisTamam = (mac: any, komiserProfil?: any) => {
    if (!mac || !mac.skor_girildi) return false;
    const katBuyuk = turkceBuyukHarf(mac.kategori_adi);
    const anaKat = getAnaKategori(mac.kategori_adi);
    const isBAL = katBuyuk.includes('BAL') || katBuyuk.includes('BÖLGESEL');
    const isPGL = katBuyuk.includes('PGL') || katBuyuk.includes('P.G.L') || katBuyuk.includes('PROFESYONELLİĞE GEÇİŞ');

    // ⛔ KESİN KURAL: P.G.L maçında görevli kişi Denetçi ise bordroya ASLA giremez!
    if (isPGL || isBAL) {
        const kodBuyuk = turkceBuyukHarf(mac.mac_kodu || '');
        const komiserAdi = turkceBuyukHarf(komiserProfil?.ad_soyad || '').replace(/\s+/g, ' ').trim();
        const denetciMi =
            komiserProfil?.pgl_denetcisi === true ||
            kodBuyuk.includes('DENETÇİ') ||
            PGL_DENETCI_ISIMLERI_GLOBAL.some((isim) => komiserAdi.includes(isim));

        if (denetciMi) return false;
    }

    if (anaKat === 'amator' && !isBAL && !isPGL) {
        const detay = parseDetay(mac.tff_rapor_detaylari);
        if (!detay.detayli_kaydedildi) return false;
    }
    return true;
};

// 🔥 YENİ KESİN HAKEM VE GÖZLEMCİ KURALLARI (ADMIN İLE %100 EŞİTLENDİ) 🔥
const getHakemGosterimModu = (kategori: any): 'tek_hakem' | 'uc_hakem' | 'uc_ve_gozlemci' | 'dort_ve_gozlemci' | 'dort_kutu' => {
    if (!kategori) return 'uc_ve_gozlemci'; 
    const kat = turkceBuyukHarf(kategori);
    
    const isGelisim = kat.includes('GELİŞİM') || kat.includes('AKADEMİ') || kat.includes('ELİT') || kat.includes('TFF U');
    const isKizlar = kat.includes('KIZLAR') || kat.includes('KIZ');
    const isKadinlar = kat.includes('KADIN') && !isKizlar;
    const isPGLveyaBAL = kat.includes('PGL') || kat.includes('P.G.L') || kat.includes('PROFESYONELLİĞE GEÇİŞ') || kat.includes('BAL') || kat.includes('BÖLGESEL');

    // 1. P.G.L (Eski BAL) ve PAF -> 4 Hakem + Gözlemci
    if (isPGLveyaBAL || kat.includes('PAF')) return 'dort_ve_gozlemci';

    // 2. KIZLAR VE KADINLAR LİGLERİ (Öncelikli kontrol: Kızlar U15/U17 gözlemcisiz 3 hakem!)
    if (isKizlar) return 'uc_hakem';
    if (isKadinlar) {
        if (kat.includes('SÜPER')) return 'dort_ve_gozlemci';
        return 'uc_ve_gozlemci';
    }

    // 3. ERKEK GELİŞİM LİGLERİ
    if (isGelisim) {
        if (kat.includes('U13') || kat.includes('U 13') || kat.includes('U-13')) return 'tek_hakem';
        if (kat.includes('U14') || kat.includes('U 14') || kat.includes('U-14') ||
            kat.includes('U15') || kat.includes('U 15') || kat.includes('U-15') ||
            kat.includes('U16') || kat.includes('U 16') || kat.includes('U-16')) return 'uc_hakem';
        if (kat.includes('U17') || kat.includes('U 17') || kat.includes('U-17') ||
            kat.includes('U18') || kat.includes('U 18') || kat.includes('U-18') ||
            kat.includes('U19') || kat.includes('U 19') || kat.includes('U-19')) return 'dort_ve_gozlemci';
    }

    // 4. YEREL LİGLER (Tüm Şubelerle Uyumlu)
    if (kat.includes('U11') || kat.includes('U 11') || kat.includes('U-11') || kat.includes('11 YAŞ') ||
        kat.includes('U12') || kat.includes('U 12') || kat.includes('U-12') || kat.includes('12 YAŞ') ||
        kat.includes('U13') || kat.includes('U 13') || kat.includes('U-13') || kat.includes('13 YAŞ') ||
        kat.includes('U14') || kat.includes('U 14') || kat.includes('U-14') || kat.includes('14 YAŞ')) {
        return 'tek_hakem';
    }
    
    if (kat.includes('U15') || kat.includes('U 15') || kat.includes('U-15') || kat.includes('15 YAŞ') ||
        kat.includes('U16') || kat.includes('U 16') || kat.includes('U-16') || kat.includes('16 YAŞ')) {
        return 'uc_hakem';
    }
    
    return 'uc_ve_gozlemci';
};

const formatKategori = (rawKategori: any) => {
    if (!rawKategori) return 'BELİRTİLMEMİŞ LİG';
    let kat = turkceBuyukHarf(rawKategori).trim().replace(/\s+/g, ' ');

    // Play-Off ibaresi varsa koru
    const playOffVar = /\bPLAY\s*-?\s*OFF\b/.test(kat);
    const playOffEk = playOffVar ? ' PLAY-OFF' : '';
    kat = kat.replace(/\bPLAY\s*-?\s*OFF\b/g, '').trim();

    kat = kat.replace(/\s+LİGİ$/g, '').replace(/\s+LİG$/g, '').trim();

    // 1. ÖNCE KIZLAR VE KADINLAR (GELİŞİM kelimesi KIZLAR'ı yutmasın!)
    if (kat.includes('KIZ')) {
        const kizYas = kat.match(/(\d{2})/);
        if (kizYas) return `TFF U${kizYas[1]} KIZLAR GELİŞİM LİGİ${playOffEk}`;
        return `TFF KIZLAR GELİŞİM LİGİ${playOffEk}`;
    }
    if (kat.includes('KADIN')) {
        if (kat.includes('SÜPER')) return `TFF KADINLAR SÜPER LİGİ${playOffEk}`;
        if (kat.includes('1.')) return `TFF KADINLAR 1. LİGİ${playOffEk}`;
        if (kat.includes('2.')) return `TFF KADINLAR 2. LİGİ${playOffEk}`;
        if (kat.includes('3.')) return `TFF KADINLAR 3. LİGİ${playOffEk}`;
        return `${kat} LİGİ${playOffEk}`;
    }

    // 2. TFF P.G.L VE ESKİ BAL -> TFF P.G.L
    if (kat.includes('PGL') || kat.includes('P.G.L') || kat.includes('PROFESYONELLİĞE GEÇİŞ') || kat.includes('BÖLGESEL') || kat.includes('BAL')) {
        return `TFF P.G.L${playOffEk}`;
    }

    // 3. PAF VE ERKEK TFF GELİŞİM LİGLERİ
    if (kat === 'PAF' || kat.startsWith('PAF ')) return `PAF LİGİ${playOffEk}`;
    if (kat.includes('GELİŞİM') || kat.includes('AKADEMİ') || kat.includes('ELİT') || kat.includes('TFF U')) {
        const yasMatch = kat.match(/(\d{2})/);
        if (yasMatch) return `TFF U${yasMatch[1]} GELİŞİM LİGİ${playOffEk}`;
        return `TFF GELİŞİM LİGİ${playOffEk}`;
    }

    // 4. BÜYÜKLER YEREL AMATÖR (Şehrine göre: İZMİR SÜPER AMATÖR, KOCAELİ SÜPER AMATÖR vb.)
    const buyukAmatorIlMatch = kat.match(/^(İZMİR|KOCAELİ|İSTANBUL|ANKARA|BURSA|ANTALYA|MANİSA|AYDIN|MUĞLA|BALIKESİR|DENİZLİ|SAKARYA|TRABZON|SAMSUN|ADANA)\s+/);
    const varsayilanIl = typeof window !== 'undefined' && localStorage.getItem('aktifSehir')
        ? turkceBuyukHarf(localStorage.getItem('aktifSehir'))
        : 'İZMİR';
    const amatorIl = buyukAmatorIlMatch ? buyukAmatorIlMatch[1] : (varsayilanIl === 'GENELMERKEZ' ? 'İZMİR' : varsayilanIl);

    if (kat.includes('SÜPER AMATÖR')) return `${amatorIl} SÜPER AMATÖR${playOffEk}`;
    if (kat.includes('1.') && kat.includes('AMATÖR')) return `${amatorIl} 1. AMATÖR${playOffEk}`;
    if (kat.includes('2.') && kat.includes('AMATÖR')) return `${amatorIl} 2. AMATÖR${playOffEk}`;
    if (kat.includes('ZİRAAT') || kat.includes('TÜRKİYE KUPASI') || kat === 'ZTK') return 'ZİRAAT TÜRKİYE KUPASI';

    // 5. YEREL ALTYAPI (İZMİR U14 LİGİ, KOCAELİ U14 LİGİ vb.)
    const amatorYasMatch = kat.match(/^(?:([A-ZÇĞİÖŞÜ]+)\s+)?U\s*-?\s*(\d{2})/);
    if (amatorYasMatch && !kat.includes('PROF') && !kat.includes('TFF')) {
        const ilAdi = amatorYasMatch[1] || 'İZMİR';
        return `${ilAdi} U${amatorYasMatch[2]} LİGİ${playOffEk}`;
    }

    return `${kat} LİGİ${playOffEk}`;
}

const formatMacKodu = (kod: any) => {
    if (!kod) return '-';
    const s = String(kod).trim();
    if (s.length === 1 && !isNaN(Number(s))) return `0${s}`;
    return s;
}

const guvenliTarih = (tarihMetni: any) => {
    if (!tarihMetni) return "-";
    try {
        const str = String(tarihMetni);
        if (str.includes('-')) {
            const parts = str.split('-');
            if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`; 
        }
        return str;
    } catch (e) { return "-"; }
}

const guvenliSaat = (saatMetni: any) => {
    if (!saatMetni) return "-";
    try { return String(saatMetni).substring(0, 5); } catch (e) { return "-"; }
}

const getAyYil = (tarihMetni: any) => {
    if (!tarihMetni) return null;
    try {
        const str = String(tarihMetni).trim();
        let y = 0, m = 0;
        if (str.includes('.')) {
            const p = str.split('.');
            if (p.length === 3) { m = Number(p[1]); y = Number(p[2]); }
            else if (p.length === 2) { m = Number(p[1]); y = new Date().getFullYear(); }
        } else if (str.includes('/')) {
            const p = str.split('/');
            if (p.length === 3) { m = Number(p[1]); y = Number(p[2]); }
            else if (p.length === 2) { m = Number(p[1]); y = new Date().getFullYear(); }
        } else if (str.includes('-')) {
            const p = str.split('-');
            if (p.length === 3) {
                if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]); }
                else { m = Number(p[1]); y = Number(p[2]); }
            } else if (p.length === 2) {
                m = Number(p[1]); y = new Date().getFullYear();
            }
        }
        if (y > 2000 && m >= 1 && m <= 12) return `${y}-${String(m).padStart(2, '0')}`;
        return null;
    } catch (e) { return null; }
}

// 🔥 BORDRO ( BORDROLAR) FİLTRESİ: KİMLER HAKEDİŞ ALACAK? 🔥
const isBordroKategori = (kategoriAdi: string) => {
      if (!kategoriAdi) return false;
      
      // SÜPER ZEKA DOKUNUŞU: Kategori adındaki TÜM BOŞLUKLARI siliyoruz. 
      const kat = kategoriAdi.toLocaleUpperCase('tr-TR').replace(/\s+/g, ''); 

      // 1. KESİNLİKLE BORDRO DIŞI KALACAKLAR (Asla boşluk kullanmıyoruz çünkü üstte sildik!)
      const yasakliKelimeler = [
          'PAF', 'KADIN', 'KIZ', 'GELİŞİM', 'GELISIM', 'GELŞİM', 'GELSIM', 'AKADEMİ', 'AKADEMI', 'ELİT', 'ELIT'  
      ];
      
      for (let i = 0; i < yasakliKelimeler.length; i++) {
          if (kat.includes(yasakliKelimeler[i])) return false;
      }

      // 2. BORDROYA GİRMESİNE İZİN VERİLEN AĞIR TOPLAR
      if (
          kat.includes('SÜPERLİG') || 
          kat.includes('1.LİG') || 
          kat.includes('2.LİG') || 
          kat.includes('3.LİG') || 
          kat.includes('BAL') || 
          kat.includes('BÖLGESEL') || 
          kat.includes('AMATÖR') || 
          kat.includes('İZMİR') || 
          kat.includes('KOCAELİ') || 
          kat.includes('KUPA') ||
          kat.includes('ZİRAAT') ||
          kat.includes('PROFESYONEL') ||
          kat.includes('PGL') || kat.includes('P.G.L') || // 🔥 PGL'NİN BORDROYA GİRMESİ GARANTİLENDİ 🔥
          kat.includes('U1') || // U19, U18, U17, ..., U10 (Yerel Ligler)
          kat.includes('U2') || // U21 vb.
          kat.includes('U-') ||
          kat.includes('TRENDYOL') || 
          kat.includes('NESİNE') || 
          kat.includes('ZTK') || 
          kat.includes('TFFSÜPER')
      ) {
          return true;
      }

      return false; 
  };
// 🔥 SIFIR HATA: KESİN HAFTA MOTORU 🔥
const haftaNoHesapla = (islemZamaniMs: number) => {
    if (!islemZamaniMs) return 0;
    
    const d = new Date(islemZamaniMs);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const gun = String(d.getDate()).padStart(2, '0');
    const islemTarihiStr = `${y}-${m}-${gun}`;
    
    // Eğer tarih 16 Ekim 2026'dan önceyse 0. Hafta
    if (islemTarihiStr < "2026-10-16") return 0;
    
    // Saat farklarını ve Vercel timezone sapmalarını önlemek için net UTC tarihi:
    const msBaslangic = Date.parse("2026-10-16T00:00:00Z");
    const msIslem = Date.parse(`${islemTarihiStr}T00:00:00Z`);
    
    const farkGun = Math.floor((msIslem - msBaslangic) / (1000 * 60 * 60 * 24));
    
    return Math.floor(farkGun / 7) + 1;
};
const cumaBul = (tarihMetni: any) => {
    if (!tarihMetni) return 0
    try {
      // 🔥 SAYISAL ZAMAN (Date.now) GELDİĞİNDE DOĞRUDAN CUMAYI HESAPLA 🔥
      if (typeof tarihMetni === 'number') {
        const d = new Date(tarihMetni);
        if (isNaN(d.getTime())) return 0;
        const gun = d.getDay();
        const fark = gun >= 5 ? gun - 5 : gun + 2;
        d.setDate(d.getDate() - fark);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
      }
      const str = String(tarihMetni).trim();
      let y = 0, m = 0, dNum = 0;
      if (str.includes('.')) {
          const p = str.split('.');
          if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
          else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
      } else if (str.includes('/')) {
          const p = str.split('/');
          if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
          else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
      } else if (str.includes('-')) {
          const p = str.split('-');
          if (p.length === 3) {
              if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
              else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
          } else if (p.length === 2) {
              dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
          }
      }
      if (!y || isNaN(y)) return 0;
      const d = new Date(y, m, dNum);
      if (isNaN(d.getTime())) return 0;
      const gun = d.getDay();
      const fark = gun >= 5 ? gun - 5 : gun + 2;
      d.setDate(d.getDate() - fark);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    } catch (e) { return 0; }
}

const getZaman = (mac: any) => {
    if (!mac || !mac.tarih) return 0;
    try {
        const str = String(mac.tarih);
        let y = 0, m = 0, dNum = 0;
        if (str.includes('.')) {
            const p = str.split('.');
            if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
        } else if (str.includes('-')) {
            const p = str.split('-');
            if (p.length === 3) {
                if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
                else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            }
        }
        let saat = 0, dakika = 0;
        if (mac.saat) {
            const strSaat = String(mac.saat);
            const parcaSaat = strSaat.split(':');
            saat = parseInt(parcaSaat[0] || '0', 10);
            dakika = parseInt(parcaSaat[1] || '0', 10);
        }
        const d = new Date(y, m, dNum, saat, dakika);
        return isNaN(d.getTime()) ? 0 : d.getTime();
    } catch (e) { return 0; }
};

const siralamaFiltresi = (a: any, b: any) => getZaman(a) - getZaman(b);

const isMazeretWindowOpen = (sehir: string) => {
    const now = new Date();
    const day = now.getDay();  
    const hour = now.getHours();

    // 🟢 KOCAELİ KURALLARI (Sadece Pazar 21:00 sonrası ve Pazartesi tüm gün açık)
    if (sehir === 'kocaeli') {
        if (day === 0 && hour >= 21) return true;
        if (day === 1) return true;
        return false;
    } 
    // 🔵 İZMİR VE DİĞER ŞUBELER (Pazar 21:00'den Salı 23:59'a kadar açık)
    else {
        if (day === 0 && hour >= 21) return true;
        if (day === 1) return true;
        if (day === 2) return true;
        return false;
    }
};

const gelisimOrganizasyon = [
    { id: 'ambulans', text: '1. Müsabakada Ambulans Bulunduruldu mu?' },
    { id: 'doktor', text: '2. Müsabakada ev sahibi takım tarafından doktor görevlendirildi mi?' },
    { id: 'anons', text: '3. Anons sistemi çalışıyor mu?' },
    { id: 'sedyeci', text: '4. Müsabakada ev sahibi takım tarafından sedyeci (2 kişi) görevlendirildi mi?' }
];

const gelisimTeknik = [
    { id: 'soyunma_odasi', text: '1. Hakem ve Takım Soyunma Odası' }, { id: 'oyun_alani', text: '2. Oyun Alanı' },
    { id: 'kale_aglari', text: '3. Kale ve Ağları' }, { id: 'saha_cizgileri', text: '4. Saha Çizgileri' },
    { id: 'kose_gonderleri', text: '5. Köşe Gönderleri' }, { id: 'teknik_alan', text: '6. Teknik Alan' },
    { id: 'yedek_kulubeleri', text: '7. Yedek Kulübeleri' }, { id: 'skor_tabelasi', text: '8. Skor Tabelası' },
    { id: 'oyuncu_degistirme', text: '9. Oyuncu Değiştirme Tabelası' }
];

const renderGelisimCheckbox = (etiket: string, deger: any, onChange: (val: string) => void, id: string, isAktif: boolean) => (
    <div key={id} className="flex justify-between items-center border-b border-dashed border-slate-300 py-1">
        <span className="text-[10px] w-3/4">{etiket}</span>
        <div className="flex gap-4 w-1/4 justify-end pr-2">
            <label className={`flex items-center gap-1 text-[10px] ${isAktif ? 'cursor-pointer' : 'pointer-events-none'}`}>
                Evet 
                <div className={`w-4 h-4 border border-black flex items-center justify-center text-xs font-bold bg-white ${deger === 'evet' ? 'bg-slate-200' : ''}`}>{deger === 'evet' ? 'X' : ''}</div>
                <input type="radio" className="hidden" checked={deger === 'evet'} onChange={() => onChange('evet')} disabled={!isAktif} />
            </label>
            <label className={`flex items-center gap-1 text-[10px] ${isAktif ? 'cursor-pointer' : 'pointer-events-none'}`}>
                Hayır 
                <div className={`w-4 h-4 border border-black flex items-center justify-center text-xs font-bold bg-white ${deger === 'hayir' ? 'bg-slate-200' : ''}`}>{deger === 'hayir' ? 'X' : ''}</div>
                <input type="radio" className="hidden" checked={deger === 'hayir'} onChange={() => onChange('hayir')} disabled={!isAktif} />
            </label>
        </div>
    </div>
);

const temizHakem = (isim: any) => {
    if (!isim) return '';
    const s = turkceBuyukHarf(isim).replace(/\s+/g, ' ').trim();
    if (s === 'YENI_KAYIT' || s.includes('TIKLA') || s.includes('LÜTFEN SEÇ') || s === '-- SEÇ --') return '';
    return s;
};

// 🔥 GERÇEK HAKEM AD-SOYAD DOĞRULAYICI ("-", "YOK", TEK KELİME VB. GEÇEMEZ) 🔥
const gecerliHakemAdiMi = (isim: any): boolean => {
    const s = temizHakem(isim);
    if (!s || s.length < 5) return false;
    if (!/^[A-ZÇĞİÖŞÜ\s.\-]+$/.test(s)) return false;

    const sadeceHarfler = s.replace(/[^A-ZÇĞİÖŞÜ]/g, '');
    if (sadeceHarfler.length < 4) return false;

    const yasakliTam = [
        'YOK', 'YOKTUR', 'BOS', 'BOŞ', 'BELIRSIZ', 'BELİRSİZ', 'BILINMIYOR', 'BİLİNMİYOR',
        'ATANMADI', 'GELMEDI', 'GELMEDİ', 'HAKEM', 'ORTA HAKEM', 'YARDIMCI HAKEM',
        'GOZLEMCI', 'GÖZLEMCİ', 'SEÇ', 'SEC', 'YAZ', 'TEST', 'DENEME'
    ];
    if (yasakliTam.includes(s)) return false;

    const kelimeler = s.split(/[\s.]+/).filter(Boolean);
    if (kelimeler.length < 2) return false;
    if (kelimeler.some((k) => ['YOK', 'YOKTUR', 'ATANMADI', 'BELİRSİZ', 'BELIRSIZ', 'BİLİNMİYOR', 'BILINMIYOR'].includes(k))) {
        return false;
    }
    const soyad = kelimeler[kelimeler.length - 1];
    return soyad.length >= 2;
};

const gecerliGozlemciAdiMi = (isim: any): boolean => {
    const s = temizHakem(isim);
    if (!s || s.length < 3) return false;
    if (!/^[A-ZÇĞİÖŞÜ\s.\-]+$/.test(s)) return false;
    const sadeceHarfler = s.replace(/[^A-ZÇĞİÖŞÜ]/g, '');
    return sadeceHarfler.length >= 3;
};

// 🔥 AMATÖR + GELİŞİM + KADINLAR ORTAK ZORUNLU HAKEM & PERSONEL DENETÇİSİ 🔥
const detayliRaporHakemEksikleriBul = (kategoriAdi: any, detay: any): string[] => {
    const hakemModu = getHakemGosterimModu(kategoriAdi);
    const eksikler: string[] = [];

    const hOrta = temizHakem(detay?.hakem);
    const hY1 = temizHakem(detay?.y_hakem_1);
    const hY2 = temizHakem(detay?.y_hakem_2);
    const h4 = temizHakem(detay?.hakem_4);
    const goz = temizHakem(detay?.gozlemci);

    if (!gecerliHakemAdiMi(hOrta)) {
        eksikler.push('Orta Hakem (Ad ve Soyad olarak seçilmelidir)');
    }

    if (hakemModu === 'uc_hakem' || hakemModu === 'uc_ve_gozlemci' || hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') {
        if (!gecerliHakemAdiMi(hY1)) eksikler.push('1. Yardımcı Hakem (Ad ve Soyad olarak seçilmelidir)');
        if (!gecerliHakemAdiMi(hY2)) eksikler.push('2. Yardımcı Hakem (Ad ve Soyad olarak seçilmelidir)');
    }

    if (hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') {
        if (!gecerliHakemAdiMi(h4)) eksikler.push('4. Hakem (Ad ve Soyad olarak seçilmelidir)');
    }

    // Aynı hakemin birden fazla göreve yazılmasını engelle
    const girilenHakemler = [
        gecerliHakemAdiMi(hOrta) ? hOrta : '',
        (hakemModu !== 'tek_hakem' && gecerliHakemAdiMi(hY1)) ? hY1 : '',
        (hakemModu !== 'tek_hakem' && gecerliHakemAdiMi(hY2)) ? hY2 : '',
        ((hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') && gecerliHakemAdiMi(h4)) ? h4 : ''
    ].filter(Boolean);

    const tekilSet = new Set(girilenHakemler);
    if (tekilSet.size !== girilenHakemler.length) {
        eksikler.push('Aynı hakem ismi birden fazla hakem görevine yazılamaz');
    }

    if (hakemModu === 'uc_ve_gozlemci' || hakemModu === 'dort_ve_gozlemci') {
        if (!gecerliGozlemciAdiMi(goz)) eksikler.push('Müsabaka Gözlemcisi Adı');
    }

    if (!detay?.saglik || detay.saglik === '') {
        eksikler.push('Sağlık Görevlisi Durumu (VAR / YOK)');
    }
    if (!detay?.guvenlik || detay.guvenlik === '') {
        eksikler.push('Emniyet Gücü Durumu (VAR / YOK)');
    }

    return eksikler;
};
// 🔥 Mazeret Ekranı İçin Akıllı Tarih Aralığı Motoru 🔥
const getHaftaTarihAraligi = (haftaNo: number) => {
    if (haftaNo <= 0) return '';
    // Sistem 1. Hafta olarak 16 Ekim 2026 Cuma'yı baz alır
    const baslangicTarihi = new Date('2026-10-16T00:00:00Z');
    baslangicTarihi.setDate(baslangicTarihi.getDate() + ((haftaNo - 1) * 7));
    
    const bitisTarihi = new Date(baslangicTarihi);
    bitisTarihi.setDate(baslangicTarihi.getDate() + 6);
    
    const formatOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
    return `${baslangicTarihi.toLocaleDateString('tr-TR', formatOptions)} Cuma - ${bitisTarihi.toLocaleDateString('tr-TR', formatOptions)} Perşembe`;
};
// 🔥 Mazeret Ekranı İçin Günlerin Tarihini Bulan Motor 🔥
const getGunTarihi = (haftaNo: number, gunIndex: number) => {
    if (haftaNo <= 0) return '';
    const hedefTarih = new Date('2026-10-16T00:00:00Z');
    hedefTarih.setDate(hedefTarih.getDate() + ((haftaNo - 1) * 7) + gunIndex);
    
    const aylar = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
    return `${hedefTarih.getDate()} ${aylar[hedefTarih.getMonth()]}`;
};
// 🔥 TÜRKÇE HARF DUYARSIZ AKILLI ARAMA NORMALİZASYONU 🔥

const aramaNormalize = (metin: any): string => {

    if (!metin) return '';

    return turkceBuyukHarf(metin)

        .replace(/İ/g, 'I')

        .replace(/Ş/g, 'S')

        .replace(/Ğ/g, 'G')

        .replace(/Ü/g, 'U')

        .replace(/Ö/g, 'O')

        .replace(/Ç/g, 'C')

        .replace(/\s+/g, ' ')

        .trim();

};



// 🔥 SUPABASE HAKEM & GÖZLEMCİ ZIRHLI KAYIT MOTORU 🔥

const veritabaninaKisiEkle = async (

    tablo: 'hakemler' | 'gozlemciler',

    hamIsim: any,

    hamSehir: any

): Promise<{ basarili: boolean; isim: string; hata?: string }> => {

    const temizIsim = turkceBuyukHarf(hamIsim || '').replace(/\s+/g, ' ').trim();

    if (

        !temizIsim ||

        temizIsim.length < 3 ||

        temizIsim === 'YENI_KAYIT' ||

        temizIsim.includes('TIKLA') ||

        temizIsim.includes('LÜTFEN SEÇ') ||

        temizIsim === '-- SEÇ --'

    ) {

        return { basarili: false, isim: '' };

    }



    const kayitliSehir = typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '';

    let hedefSehir = String(hamSehir || kayitliSehir || 'izmir').toLowerCase().trim();

    if (!hedefSehir || hedefSehir === 'genelmerkez') hedefSehir = 'izmir';



    try {

        const { data: mevcutlar, error: selectErr } = await supabase

            .from(tablo)

            .select('ad_soyad')

            .eq('sehir', hedefSehir);



        if (!selectErr && Array.isArray(mevcutlar)) {

            const zatenVar = mevcutlar.some(

                (k: any) => aramaNormalize(k?.ad_soyad) === aramaNormalize(temizIsim)

            );

            if (zatenVar) {

                return { basarili: true, isim: temizIsim };

            }

        }



        const denenecekPayloadlar: Record<string, any>[] = [

            { ad_soyad: temizIsim, sehir: hedefSehir, bolge: turkceBuyukHarf(hedefSehir), aktif_mi: true },

            { ad_soyad: temizIsim, sehir: hedefSehir, bolge: turkceBuyukHarf(hedefSehir) },

            { ad_soyad: temizIsim, sehir: hedefSehir }

        ];



        let sonHataMesaji = '';



        for (const payload of denenecekPayloadlar) {

            const { error: insErr } = await supabase.from(tablo).insert([payload]);

            if (!insErr) {

                return { basarili: true, isim: temizIsim };

            }



            sonHataMesaji = insErr.message || String(insErr);

            const hataKodu = (insErr as any).code || '';



            if (hataKodu === '23505' || sonHataMesaji.toLowerCase().includes('pkey')) {

                const { data: sonKayit } = await supabase

                    .from(tablo)

                    .select('id')

                    .order('id', { ascending: false })

                    .limit(1);

                const yeniId = (sonKayit && sonKayit[0]?.id ? Number(sonKayit[0].id) : 0) + 1;

                const { error: retryErr } = await supabase

                    .from(tablo)

                    .insert([{ id: yeniId, ...payload }]);

                if (!retryErr) {

                    return { basarili: true, isim: temizIsim };

                }

                sonHataMesaji = retryErr.message || sonHataMesaji;

            }



            if (hataKodu === '42501' || sonHataMesaji.toLowerCase().includes('row-level security')) {

                break;

            }

        }



        console.error(`[${tablo}] Supabase kayıt hatası:`, sonHataMesaji);

        return { basarili: false, isim: temizIsim, hata: sonHataMesaji };

    } catch (err: any) {

        console.error(`[${tablo}] beklenmeyen hata:`, err);

        return { basarili: false, isim: temizIsim, hata: err?.message || 'Bağlantı hatası' };

    }

};



// 🔥 TAM EKRAN SİYAH KLAVYE DOSTU AKILLI HAKEM / GÖZLEMCİ SEÇİCİ 🔥
interface AkilliKisiSeciciProps {
    tip: 'hakem' | 'gozlemci';
    deger: string;
    liste: string[];
    sehir: string;
    tema?: 'koyu' | 'acik';
    onChange: (yeniDeger: string) => void;
    onYeniKaydedildi?: (yeniIsim: string) => void;
}

const AkilliKisiSecici = ({
    tip,
    deger,
    liste,
    tema = 'koyu',
    onChange
}: AkilliKisiSeciciProps) => {
    const [acik, setAcik] = useState(false);
    const [arama, setArama] = useState('');
    const [vpBoyut, setVpBoyut] = useState<{ top: number; height: number } | null>(null);
    const inputRef = React.useRef<HTMLInputElement>(null);
    const listeRef = React.useRef<HTMLDivElement>(null);

    const temizDeger = (!deger || deger === 'YENI_KAYIT') ? '' : deger;
    const isKoyu = tema === 'koyu';
    const rolEtiketi = tip === 'hakem' ? 'HAKEM' : 'GÖZLEMCİ';

    // Mobil klavye açıldığında görünür ekran yüksekliğini milimetrik takip et
    useEffect(() => {
        if (!acik || typeof window === 'undefined') return;

        const oncekiOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const guncelleViewport = () => {
            const vv = window.visualViewport;
            if (vv) {
                setVpBoyut({ top: vv.offsetTop, height: vv.height });
            } else {
                setVpBoyut({ top: 0, height: window.innerHeight });
            }
        };

        guncelleViewport();
        const vv = window.visualViewport;
        if (vv) {
            vv.addEventListener('resize', guncelleViewport);
            vv.addEventListener('scroll', guncelleViewport);
        }
        window.addEventListener('resize', guncelleViewport);

        const focusTimer = setTimeout(() => {
            inputRef.current?.focus();
        }, 60);

        return () => {
            clearTimeout(focusTimer);
            document.body.style.overflow = oncekiOverflow;
            if (vv) {
                vv.removeEventListener('resize', guncelleViewport);
                vv.removeEventListener('scroll', guncelleViewport);
            }
            window.removeEventListener('resize', guncelleViewport);
        };
    }, [acik]);

    const arananNorm = aramaNormalize(arama);
    const filtrelenmisListe = React.useMemo(() => {
        const temizListe = [...(Array.isArray(liste) ? liste : [])].sort((a, b) =>
            String(a || '').localeCompare(String(b || ''), 'tr-TR')
        );
        if (!arananNorm) return temizListe;

        const baslayanlar: string[] = [];
        const icerenler: string[] = [];

        temizListe.forEach((isim: string) => {
            const norm = aramaNormalize(isim);
            if (norm.startsWith(arananNorm)) baslayanlar.push(isim);
            else if (norm.includes(arananNorm)) icerenler.push(isim);
        });

        return [...baslayanlar, ...icerenler];
    }, [liste, arananNorm]);

    useEffect(() => {
        if (listeRef.current) {
            listeRef.current.scrollTop = 0;
        }
    }, [arananNorm]);

    const yazilanBuyuk = turkceBuyukHarf(arama).replace(/\s+/g, ' ').trim();
    const birebirVarMi = React.useMemo(() => {
        if (!arananNorm) return false;
        return (Array.isArray(liste) ? liste : []).some((isim: string) => aramaNormalize(isim) === arananNorm);
    }, [liste, arananNorm]);

    const kapat = () => {
        setAcik(false);
        setArama('');
    };

    // SADECE FORMA SEÇER (Veritabanına kayıt yalnızca Rapor veya Maç Önü kaydedildiğinde yapılır)
    const secimYap = (isim: string) => {
        onChange(turkceBuyukHarf(isim).replace(/\s+/g, ' ').trim());
        kapat();
    };

    return (
        <div className="w-full">
            <div
                onClick={() => setAcik(true)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border-2 cursor-pointer transition-colors shadow-sm ${
                    isKoyu
                        ? 'bg-slate-800 border-slate-600 hover:border-blue-500 text-white'
                        : 'bg-slate-100 border-slate-300 hover:border-blue-500 text-slate-800'
                }`}
            >
                <span className={`text-xs font-black truncate flex-1 text-left ${!temizDeger ? (isKoyu ? 'text-slate-400 font-bold' : 'text-slate-500 font-bold') : ''}`}>
                    {temizDeger || `🔍 ${rolEtiketi} SEÇMEK İÇİN DOKUNUN...`}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                    {temizDeger && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange('');
                            }}
                            className="bg-red-600 hover:bg-red-700 text-white px-2 py-0.5 rounded text-[10px] font-black leading-tight"
                            title="Seçimi Temizle"
                        >
                            ✕
                        </button>
                    )}
                    <span className={`text-xs font-black px-1.5 py-0.5 rounded ${isKoyu ? 'bg-slate-700 text-blue-400' : 'bg-slate-200 text-slate-700'}`}>SEÇ</span>
                </div>
            </div>

            {acik && typeof document !== 'undefined' && createPortal(
                <div
                    style={
                        vpBoyut
                            ? { top: `${vpBoyut.top}px`, height: `${vpBoyut.height}px` }
                            : { top: 0, height: '100dvh' }
                    }
                    className="fixed left-0 right-0 z-[99999] bg-black flex flex-col w-full overflow-hidden font-sans select-none"
                >
                    {/* 1. EN ÜST KOYU BAŞLIK ŞERİDİ */}
                    <div className="shrink-0 bg-slate-950 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm">{tip === 'hakem' ? '⚖️' : '👁️'}</span>
                            <span className="text-white font-black text-xs md:text-sm tracking-widest uppercase truncate">
                                {rolEtiketi} SEÇİM EKRANI
                            </span>
                            <span className="bg-blue-900/60 text-blue-300 border border-blue-700/60 text-[10px] font-black px-2 py-0.5 rounded-full shrink-0">
                                {filtrelenmisListe.length} İSİM
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={kapat}
                            className="bg-red-600 hover:bg-red-700 active:scale-95 text-white font-black text-xs px-3.5 py-1.5 rounded-lg tracking-wider shadow shrink-0"
                        >
                            ✕ KAPAT
                        </button>
                    </div>

                    {/* 2. ÜSTTE A'DAN Z'YE TAM SATIR İSİM LİSTESİ */}
                    <div
                        ref={listeRef}
                        className="flex-1 overflow-y-auto overscroll-contain bg-slate-950 divide-y divide-slate-800/90"
                    >
                        {yazilanBuyuk.length >= 3 && !birebirVarMi && (
                            <div className="p-2.5 bg-slate-900 border-b border-blue-700/60 sticky top-0 z-10">
                                {(tip === 'hakem' ? gecerliHakemAdiMi(yazilanBuyuk) : gecerliGozlemciAdiMi(yazilanBuyuk)) ? (
                                    <button
                                        type="button"
                                        onClick={() => secimYap(yazilanBuyuk)}
                                        className="w-full bg-blue-700 hover:bg-blue-600 active:bg-blue-800 text-white font-black text-xs md:text-sm py-3 px-4 rounded-xl shadow-lg flex items-center justify-between gap-2 tracking-wide"
                                    >
                                        <span className="truncate">✍️ &quot;{yazilanBuyuk}&quot;</span>
                                        <span className="bg-white text-blue-800 px-3 py-1 rounded text-[11px] font-black shrink-0">
                                            SEÇ ›
                                        </span>
                                    </button>
                                ) : (
                                    <div className="w-full bg-amber-950/70 border border-amber-600/60 text-amber-200 text-[11px] font-bold py-2.5 px-3 rounded-xl text-center">
                                        ⚠️ Listede olmayan {rolEtiketi.toLowerCase()} eklemek için lütfen <b>AD ve SOYAD</b> olarak tam yazınız.
                                    </div>
                                )}
                            </div>
                        )}

                        {filtrelenmisListe.length === 0 ? (
                            <div className="px-4 py-8 text-center text-slate-400 text-xs font-bold">
                                {yazilanBuyuk.length < 3
                                    ? 'Eşleşen isim bulunamadı. Listede olmayan ismi seçmek için tam adı yazmaya devam edin.'
                                    : `"${yazilanBuyuk}" listede yok. Tam adı yazdıktan sonra üstteki "SEÇ ›" satırına dokunabilirsiniz.`}
                            </div>
                        ) : (
                            filtrelenmisListe.map((isim: string, idx: number) => {
                                const seciliMi = aramaNormalize(isim) === aramaNormalize(temizDeger);
                                return (
                                    <button
                                        key={`${tip}-full-${idx}`}
                                        type="button"
                                        onClick={() => secimYap(isim)}
                                        className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                                            seciliMi
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-slate-950 text-white hover:bg-slate-900 active:bg-blue-900/50'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className={`text-[11px] font-mono font-bold w-6 text-right shrink-0 ${seciliMi ? 'text-blue-100' : 'text-slate-500'}`}>
                                                {idx + 1}.
                                            </span>
                                            <span className="text-sm md:text-base font-black tracking-wide truncate">
                                                {isim}
                                            </span>
                                        </div>
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded shrink-0 ${
                                            seciliMi
                                                ? 'bg-white text-blue-700'
                                                : 'bg-slate-800 text-blue-400 border border-slate-700'
                                        }`}>
                                            {seciliMi ? '✓ SEÇİLİ' : 'SEÇ ›'}
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>

                    {/* 3. KLAVYENİN HEMEN ÜSTÜNDE SOLDAN SAĞA TAM KAPLAYAN YAZMA YERİ */}
                    <div className="shrink-0 w-full bg-slate-900 border-t-2 border-blue-500 p-2.5 shadow-[0_-10px_30px_rgba(0,0,0,0.8)]">
                        <div className="w-full flex items-center gap-2 bg-slate-950 border-2 border-blue-400 rounded-xl px-3 py-2.5">
                            <span className="text-base shrink-0">🔍</span>
                            <input
                                ref={inputRef}
                                type="text"
                                name={`tusom_${tip}_arama`}
                                autoComplete="off"
                                autoCorrect="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                value={arama}
                                onChange={(e) => setArama(turkceBuyukHarf(e.target.value))}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (filtrelenmisListe.length === 1) {
                                            secimYap(filtrelenmisListe[0]);
                                        } else if (yazilanBuyuk.length >= 3 && !birebirVarMi) {
                                            secimYap(yazilanBuyuk);
                                        }
                                    } else if (e.key === 'Escape') {
                                        kapat();
                                    }
                                }}
                                placeholder={`${rolEtiketi} adı soyadı yazın...`}
                                className="w-full bg-transparent text-white text-base font-black outline-none placeholder:text-slate-500 placeholder:font-bold"
                            />
                            {arama && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setArama('');
                                        inputRef.current?.focus();
                                    }}
                                    className="bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-black shrink-0"
                                >
                                    TEMİZLE
                                </button>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};




// 🔥 AKILLI DİSİPLİN & İHRAÇ YAKALAYICI ("2. SARIDAN İHRAÇ" DAHİL ASLA OLAYSIZ KAYDETTİRMEZ) 🔥
const metindeDisiplinOlayiVarMi = (hamMetin: any): boolean => {
    if (!hamMetin) return false;
    let norm = turkceBuyukHarf(String(hamMetin))
        .replace(/İ/g, 'I')
        .replace(/Ş/g, 'S')
        .replace(/Ğ/g, 'G')
        .replace(/Ü/g, 'U')
        .replace(/Ö/g, 'O')
        .replace(/Ç/g, 'C')
        .replace(/\s+/g, ' ')
        .trim();

    if (norm.length < 4) return false;

    // 1. Önce "ihraç olmamıştır / kırmızı kart çıkmadı / olay yoktur" gibi olumsuz (temiz) ifadeleri ayıkla
    norm = norm
        .replace(
            /(?:HERHANGI\s+BIR\s+)?(?:OLAY|IHRAC|KIRMIZI\s*KART|SARI\s*KART|KART|SORUN|TASKINLIK|KAVGA)(?:\s+(?:VE|VEYA|YADA|ILE)\s+(?:OLAY|IHRAC|KIRMIZI\s*KART|KART|SORUN|TASKINLIK|KAVGA))*\s+(?:YOKTUR|YOK|OLMADI|OLMAMISTIR|YASANMADI|YASANMAMISTIR|CIKMADI|CIKMAMISTIR|GORULMEDI|GORULMEMISTIR|GOSTERILMEDI|GOSTERILMEMISTIR|BULUNMAMAKTADIR)/g,
            ' '
        )
        .replace(/(?:IHRAC|KIRMIZI\s*KART|OLAY)\s+(?:OLMADAN|OLMAKSIZIN|YASANMADAN)/g, ' ');

    // 2. Pozitif ihraç, ikinci sarı, kırmızı kart ve saha dışı kalıpları
    const disiplinKaliplari: RegExp[] = [
        /\bIHRAC\b/,
        /\bIHRACI\b/,
        /\bKIRMIZI\s*KART/,
        /\bDIREKT\s*KIRMIZI/,
        /(?:\b2\s*\.|\bIKINCI|\bCIFT)\s*SARI/,
        /\bSARIDAN\s*(?:IHRAC|ATIL|OYUN\s*DISI|KIRMIZI)/,
        /\bSARI\s*KARTTAN\s*(?:IHRAC|ATIL|OYUN\s*DISI|KIRMIZI)/,
        /\bOYUNDAN\s*ATIL/,
        /\bOYUN\s*DISI\s*(?:KAL|BIRAK|EDIL|OL)/,
        /\bTRIBUNE\s*GONDER/,
        /\bSAHA\s*DISINA\s*(?:GONDER|CIKAR|ATIL)/,
        /\bTEKNIK\s*ALANDAN\s*(?:ATIL|IHRAC|GONDER)/,
        /\bKULUBEDEN\s*(?:ATIL|IHRAC|GONDER)/
    ];

    return disiplinKaliplari.some((rx) => rx.test(norm));
};

const rapordaDisiplinUnsuruVarMi = (detayObj: any, hizliNot?: any): boolean => {
    const d = parseDetay(detayObj);

    const evIhracVar = Array.isArray(d?.ihrac_ev) && d.ihrac_ev.some(
        (x: any) => x && (String(x.forma || '').trim() !== '' || String(x.isim || '').trim() !== '' || String(x.lisans || '').trim() !== '')
    );
    const misIhracVar = Array.isArray(d?.ihrac_mis) && d.ihrac_mis.some(
        (x: any) => x && (String(x.forma || '').trim() !== '' || String(x.isim || '').trim() !== '' || String(x.lisans || '').trim() !== '')
    );
    if (evIhracVar || misIhracVar) return true;

    if (metindeDisiplinOlayiVarMi(hizliNot)) return true;
    if (metindeDisiplinOlayiVarMi(d?.tff_not)) return true;
    if (metindeDisiplinOlayiVarMi(d?.gelisim_sorular?.olumsuz_diger)) return true;
    if (metindeDisiplinOlayiVarMi(d?.gelisim_sorular?.degerlendirme)) return true;

    if (Array.isArray(d?.ek_raporlar) && d.ek_raporlar.some((ek: any) => metindeDisiplinOlayiVarMi(ek?.text))) {
        return true;
    }

    return false;
};

// ============================================================================
// 🏟️ SIFIRA SIFIR TAM EKRAN İHRAÇ, TUTANAK VE RAPOR KOMUTA STÜDYOSU
// ============================================================================
const KULUBE_IHRAC_GOREVLERI = [
    'YÖNETİCİ',
    'TEKNİK SORUMLU',
    'ANTRENÖR',
    'KALECİ ANTRENÖRÜ',
    'MASÖR',
    'DOKTOR'
];

interface IhracGirisStudyosuProps {
    acik: boolean;
    kulupAdi: string;
    takimTipi: 'ev' | 'mis';
    mevcutKayit: { forma: string; isim: string; lisans: string } | null;
    duzenlemeMi: boolean;
    onKapat: () => void;
    onKaydet: (kayit: { forma: string; isim: string; lisans: string }, yeniEkleDevam: boolean) => void;
    onSil?: () => void;
}

const IhracGirisStudyosuModal = ({
    acik,
    kulupAdi,
    takimTipi,
    mevcutKayit,
    duzenlemeMi,
    onKapat,
    onKaydet,
    onSil
}: IhracGirisStudyosuProps) => {
    const [kisiTuru, setKisiTuru] = useState<'futbolcu' | 'gorevli'>('futbolcu');
    const [formaNo, setFormaNo] = useState('');
    const [seciliGorev, setSeciliGorev] = useState('TEKNİK SORUMLU');
    const [isim, setIsim] = useState('');
    const [lisans, setLisans] = useState('');
    const [vpBoyut, setVpBoyut] = useState<{ top: number; height: number } | null>(null);
    const formaInputRef = React.useRef<HTMLInputElement>(null);
    const isimInputRef = React.useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!acik) return;
        const gelenForma = String(mevcutKayit?.forma || '').trim();
        if (gelenForma && KULUBE_IHRAC_GOREVLERI.includes(gelenForma)) {
            setKisiTuru('gorevli');
            setSeciliGorev(gelenForma);
            setFormaNo('');
        } else {
            setKisiTuru('futbolcu');
            setFormaNo(gelenForma);
            setSeciliGorev('TEKNİK SORUMLU');
        }
        setIsim(String(mevcutKayit?.isim || ''));
        setLisans(String(mevcutKayit?.lisans || ''));
    }, [acik, mevcutKayit]);

    useEffect(() => {
        if (!acik || typeof window === 'undefined') return;
        const oncekiOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const guncelleVp = () => {
            const vv = window.visualViewport;
            if (vv) setVpBoyut({ top: vv.offsetTop, height: vv.height });
            else setVpBoyut({ top: 0, height: window.innerHeight });
        };
        guncelleVp();
        const vv = window.visualViewport;
        if (vv) {
            vv.addEventListener('resize', guncelleVp);
            vv.addEventListener('scroll', guncelleVp);
        }
        window.addEventListener('resize', guncelleVp);

        return () => {
            document.body.style.overflow = oncekiOverflow;
            if (vv) {
                vv.removeEventListener('resize', guncelleVp);
                vv.removeEventListener('scroll', guncelleVp);
            }
            window.removeEventListener('resize', guncelleVp);
        };
    }, [acik]);

    if (!acik || typeof document === 'undefined') return null;

    const kaydetIslemi = (yeniEkleDevam: boolean) => {
        const nihaiForma = kisiTuru === 'futbolcu' ? formaNo.trim() : seciliGorev;
        const nihaiIsim = turkceBuyukHarf(isim).replace(/\s+/g, ' ').trim();
        const nihaiLisans = turkceBuyukHarf(lisans).replace(/\s+/g, '').trim();

        if (!nihaiForma && !nihaiIsim) {
            alert('⚠️ Lütfen forma numarası / görev seçin veya ihraç edilen kişinin adını yazın.');
            return;
        }

        onKaydet({ forma: nihaiForma, isim: nihaiIsim, lisans: nihaiLisans }, yeniEkleDevam);

        if (yeniEkleDevam) {
            setFormaNo('');
            setIsim('');
            setLisans('');
            setTimeout(() => {
                if (kisiTuru === 'futbolcu') formaInputRef.current?.focus();
                else isimInputRef.current?.focus();
            }, 50);
        }
    };

    const hizliFormalar = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '14', '17', '20', '21', '25', '53', '61', '77', '99'];

    return createPortal(
        <div
            style={vpBoyut ? { top: `${vpBoyut.top}px`, height: `${vpBoyut.height}px` } : { top: 0, height: '100dvh' }}
            className="fixed left-0 right-0 z-[99999] bg-[#050811] text-white flex flex-col w-full overflow-hidden font-sans"
        >
            {/* ÜST BAR — EV SAHİBİ BEMBEYAZ, MİSAFİR PARLAK KEHRİBAR */}
            <div
                className={`shrink-0 px-4 py-3.5 flex items-center justify-between gap-3 border-b-4 ${
                    takimTipi === 'ev'
                        ? 'bg-white text-slate-950 border-slate-400'
                        : 'bg-amber-400 text-slate-950 border-amber-600'
                }`}
            >
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span
                            className={`text-[10px] font-black tracking-widest px-2.5 py-0.5 rounded uppercase ${
                                takimTipi === 'ev'
                                    ? 'bg-slate-950 text-white'
                                    : 'bg-slate-950 text-amber-400'
                            }`}
                        >
                            {takimTipi === 'ev' ? '🏠 EV SAHİBİ İHRAÇ EKRANI' : '🚌 MİSAFİR KULÜP İHRAÇ EKRANI'}
                        </span>
                    </div>
                    <h3 className="text-sm md:text-base font-black text-slate-950 truncate mt-1">
                        {turkceBuyukHarf(kulupAdi)}
                    </h3>
                </div>
                <button
                    type="button"
                    onClick={onKapat}
                    className="bg-slate-950 hover:bg-slate-800 text-white font-black text-xs px-4 py-2.5 rounded-xl shrink-0 shadow"
                >
                    ✕ KAPAT
                </button>
            </div>

            {/* ORTA KAYDIRILABİLİR TAM SATIR GİRİŞ ALANI */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-5 max-w-2xl w-full mx-auto">
                {/* 1. KİŞİ TÜRÜ SEÇİMİ */}
                <div>
                    <label className="block text-[11px] font-black text-slate-400 tracking-widest uppercase mb-2">
                        1. İHRAÇ EDİLEN KİŞİ
                    </label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
                        <button
                            type="button"
                            onClick={() => setKisiTuru('futbolcu')}
                            className={`py-3 px-3 rounded-xl font-black text-xs tracking-wider transition-all ${
                                kisiTuru === 'futbolcu'
                                    ? 'bg-red-600 text-white shadow-lg'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            ⚽ FUTBOLCU (FORMA)
                        </button>
                        <button
                            type="button"
                            onClick={() => setKisiTuru('gorevli')}
                            className={`py-3 px-3 rounded-xl font-black text-xs tracking-wider transition-all ${
                                kisiTuru === 'gorevli'
                                    ? 'bg-amber-600 text-white shadow-lg'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            👔 KULÜBE / GÖREVLİ
                        </button>
                    </div>
                </div>

                {/* FORMA NUMARASI VEYA GÖREV SEÇİMİ */}
                {kisiTuru === 'futbolcu' ? (
                    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                        <label className="block text-[11px] font-black text-red-400 tracking-widest uppercase mb-2">
                            FORMA NUMARASI (0 - 99)
                        </label>
                        <input
                            ref={formaInputRef}
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            value={formaNo}
                            onChange={(e) => setFormaNo(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
                            placeholder="Örn: 99"
                            className="w-full bg-slate-950 border-2 border-slate-700 focus:border-red-500 rounded-xl py-3.5 px-4 text-center text-2xl font-black text-white outline-none tracking-widest"
                        />
                        <div className="mt-3">
                            <span className="block text-[10px] font-bold text-slate-500 mb-1.5">HIZLI FORMA SEÇİMİ:</span>
                            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                                {hizliFormalar.map((no) => (
                                    <button
                                        key={`hf-${no}`}
                                        type="button"
                                        onClick={() => setFormaNo(no)}
                                        className={`min-w-[42px] h-10 rounded-lg font-black text-xs shrink-0 border transition-all ${
                                            formaNo === no
                                                ? 'bg-red-600 border-red-400 text-white shadow-md'
                                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                                        }`}
                                    >
                                        {no}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                        <label className="block text-[11px] font-black text-amber-400 tracking-widest uppercase mb-2.5">
                            KULÜBE GÖREVİNİ SEÇİN
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            {KULUBE_IHRAC_GOREVLERI.map((grv) => (
                                <button
                                    key={grv}
                                    type="button"
                                    onClick={() => setSeciliGorev(grv)}
                                    className={`py-3.5 px-3 rounded-xl font-black text-xs border text-center transition-all ${
                                        seciliGorev === grv
                                            ? 'bg-amber-600 border-amber-400 text-white shadow-md'
                                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                                    }`}
                                >
                                    {grv}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* 2. ADI SOYADI — BOYDAN BOYA TAM SATIR */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                    <label className="block text-[11px] font-black text-blue-400 tracking-widest uppercase mb-2">
                        2. İHRAÇ EDİLENİN ADI SOYADI
                    </label>
                    <input
                        ref={isimInputRef}
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        value={isim}
                        onChange={(e) => setIsim(turkceBuyukHarf(e.target.value))}
                        placeholder="Adı ve Soyadını tam yazınız..."
                        className="w-full bg-slate-950 border-2 border-slate-700 focus:border-blue-500 rounded-xl py-4 px-4 text-base font-black text-white outline-none placeholder:text-slate-600 placeholder:font-bold"
                    />
                </div>

                {/* 3. LİSANS NUMARASI — BOYDAN BOYA TAM SATIR */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
                    <label className="block text-[11px] font-black text-amber-400 tracking-widest uppercase mb-2">
                        3. TFF LİSANS NUMARASI
                    </label>
                    <input
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        value={lisans}
                        onChange={(e) => setLisans(turkceBuyukHarf(e.target.value))}
                        placeholder="Lisans numarasını giriniz..."
                        className="w-full bg-slate-950 border-2 border-slate-700 focus:border-amber-400 rounded-xl py-4 px-4 text-base font-mono font-black tracking-widest text-amber-300 outline-none placeholder:text-slate-600 placeholder:font-sans placeholder:tracking-normal placeholder:font-bold"
                    />
                </div>
            </div>

            {/* ALT SABİT AKSİYON ÇUBUĞU */}
            <div className="shrink-0 bg-slate-950 border-t border-slate-800 p-3">
                <div className="max-w-2xl mx-auto flex gap-2.5">
                    {duzenlemeMi ? (
                        <>
                            {onSil && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onSil();
                                        onKapat();
                                    }}
                                    className="bg-red-950 hover:bg-red-900 text-red-300 border border-red-800 font-black text-xs px-4 py-4 rounded-xl shrink-0"
                                >
                                    🗑️ SİL
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => kaydetIslemi(false)}
                                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs md:text-sm py-4 px-5 rounded-xl shadow-lg tracking-wider"
                            >
                                ✅ DEĞİŞİKLİĞİ KAYDET
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => kaydetIslemi(true)}
                                className="flex-1 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-black text-[11px] md:text-xs py-4 px-3 rounded-xl tracking-wide"
                            >
                                ➕ KAYDET &amp; YENİ EKLE
                            </button>
                            <button
                                type="button"
                                onClick={() => kaydetIslemi(false)}
                                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs md:text-sm py-4 px-4 rounded-xl shadow-lg tracking-wider"
                            >
                                ✅ KAYDET VE BİTİR
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

interface TutanakYazimStudyosuProps {
    acik: boolean;
    baslik: string;
    altBaslik: string;
    baslangicMetni: string;
    onKapat: () => void;
    onKaydet: (yeniMetin: string) => void;
}

const TutanakYazimStudyosuModal = ({
    acik,
    baslik,
    altBaslik,
    baslangicMetni,
    onKapat,
    onKaydet
}: TutanakYazimStudyosuProps) => {
    const [metin, setMetin] = useState('');
    const [vpBoyut, setVpBoyut] = useState<{ top: number; height: number } | null>(null);
    const textareaRef = React.useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (acik) {
            setMetin(baslangicMetni || '');
            setTimeout(() => {
                if (textareaRef.current) {
                    textareaRef.current.focus();
                    const len = textareaRef.current.value.length;
                    textareaRef.current.setSelectionRange(len, len);
                }
            }, 60);
        }
    }, [acik, baslangicMetni]);

    useEffect(() => {
        if (!acik || typeof window === 'undefined') return;
        const oncekiOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const guncelleVp = () => {
            const vv = window.visualViewport;
            if (vv) setVpBoyut({ top: vv.offsetTop, height: vv.height });
            else setVpBoyut({ top: 0, height: window.innerHeight });
        };
        guncelleVp();
        const vv = window.visualViewport;
        if (vv) {
            vv.addEventListener('resize', guncelleVp);
            vv.addEventListener('scroll', guncelleVp);
        }
        window.addEventListener('resize', guncelleVp);

        return () => {
            document.body.style.overflow = oncekiOverflow;
            if (vv) {
                vv.removeEventListener('resize', guncelleVp);
                vv.removeEventListener('scroll', guncelleVp);
            }
            window.removeEventListener('resize', guncelleVp);
        };
    }, [acik]);

    if (!acik || typeof document === 'undefined') return null;

    const kalipEkle = (kalip: string) => {
        setMetin((prev) => {
            const temiz = prev ? (prev.endsWith(' ') || prev.endsWith('\n') ? prev : `${prev} `) : '';
            return `${temiz}${kalip}`;
        });
        setTimeout(() => textareaRef.current?.focus(), 30);
    };

    const hazirKaliplar = [
        "Müsabakanın ... dakikasında ",
        "Müsabakanın bitiş düdüğünün ardından ",
        "forma numaralı oyuncu ",
        "hakeme yönelik itirazları nedeniyle ihraç edilmiştir. ",
        "Müsabaka olaysız tamamlanmıştır."
    ];

    return createPortal(
        <div
            style={vpBoyut ? { top: `${vpBoyut.top}px`, height: `${vpBoyut.height}px` } : { top: 0, height: '100dvh' }}
            className="fixed left-0 right-0 z-[99999] bg-[#050811] text-white flex flex-col w-full overflow-hidden font-sans"
        >
            {/* ÜST BAR */}
            <div className="shrink-0 bg-slate-950 border-b border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-[10px] font-black tracking-widest text-amber-400 uppercase truncate">
                        ✍️ {baslik} ({metin.length} KARAKTER)
                    </div>
                    <div className="text-xs font-bold text-slate-300 truncate">{altBaslik}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={onKapat}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black px-3 py-2 rounded-xl border border-slate-700"
                    >
                        İPTAL
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onKaydet(metin);
                            onKapat();
                        }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black px-4 py-2 rounded-xl shadow-lg tracking-wider"
                    >
                        ✅ KAYDET
                    </button>
                </div>
            </div>

            {/* HIZLI CÜMLE KALIPLARI ŞERİDİ */}
            <div className="shrink-0 bg-slate-900 border-b border-slate-800 px-3 py-2 flex items-center gap-2 overflow-x-auto scrollbar-hide">
                <span className="text-[10px] font-black text-slate-500 shrink-0">HIZLI EKLE:</span>
                {hazirKaliplar.map((k, idx) => (
                    <button
                        key={`kalip-${idx}`}
                        type="button"
                        onClick={() => kalipEkle(k)}
                        className="bg-slate-950 hover:bg-slate-800 text-amber-300 border border-slate-700 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0"
                    >
                        + {k.trim()}
                    </button>
                ))}
            </div>

            {/* SIFIRA SIFIR TAM EKRAN YAZIM ALANI */}
            <textarea
                ref={textareaRef}
                value={metin}
                onChange={(e) => setMetin(e.target.value)}
                placeholder="Müsabaka öncesi, sırası ve sonrasındaki tüm olayları, dakika, forma numarası ve eylem detaylarıyla buraya rahatça yazınız..."
                className="flex-1 w-full bg-[#070b14] text-slate-100 font-serif text-base leading-relaxed p-4 outline-none resize-none overscroll-contain placeholder:text-slate-600 placeholder:font-sans"
            />
        </div>,
        document.body
    );
};

const RaporKomutaStudyosu = (props: any) => {
    const {
        mac,
        seciliKomiser,
        aktifSehir,
        macDurumu,
        setMacDurumu,
        olayDurumu,
        setOlayDurumu,
        evSkor,
        setEvSkor,
        misafirSkor,
        setMisafirSkor,
        skorSecenekleri,
        raporNotu,
        handleHizliNotChange,
        raporDetay,
        setRaporDetay,
        raporDetayGuncelle,
        gelisimGuncelle,
        hakemListesi,
        setHakemListesi,
        gozlemciListesi,
        setGozlemciListesi,
        ekRaporFotolar,
        ekRaporDosyalar,
        handleFotoYukle,
        handleAkilliPdfYukle,
        ekRaporEkle,
        ekRaporSil,
        ekRaporGuncelle,
        skorKaydediliyor,
        skorRaporunuGonder,
        raporGonderilmis,
        detayliGoster,
        detayliGonderilmis,
        onizlemeModu,
        setOnizlemeModu,
        renderTffRaporu,
        tffTutanakIndir
    } = props;

    const [ihracModal, setIhracModal] = useState<{ takim: 'ev' | 'mis'; index: number | null } | null>(null);
    const [yazimModal, setYazimModal] = useState<{ tip: 'ana' | 'ek'; ekId?: number; baslik: string } | null>(null);

    const hakemModu = String(getHakemGosterimModu(mac?.kategori_adi));
    const raporTuru = raporTurunuBelirle(mac?.kategori_adi);
    const ortakOlayMetni = (raporDetay?.tff_not && String(raporDetay.tff_not).trim() !== '')
        ? String(raporDetay.tff_not)
        : String(raporNotu || '');

    const temizIhracListesiAl = (alan: 'ihrac_ev' | 'ihrac_mis') => {
        const ham = Array.isArray(raporDetay?.[alan]) ? raporDetay[alan] : [];
        return ham.filter(
            (x: any) =>
                x &&
                (String(x.forma || '').trim() !== '' ||
                    String(x.isim || '').trim() !== '' ||
                    String(x.lisans || '').trim() !== '')
        );
    };

    const doluEvIhraclar = temizIhracListesiAl('ihrac_ev');
    const doluMisIhraclar = temizIhracListesiAl('ihrac_mis');

    // İhraç tablosunda kayıt veya metinde "2. sarı / ihraç / kırmızı kart" varsa OLAYSIZ seçimini anında iptal et
    const zorunluDisiplinAlgilandi = React.useMemo(
        () => rapordaDisiplinUnsuruVarMi(raporDetay, ortakOlayMetni),
        [raporDetay, ortakOlayMetni]
    );

    useEffect(() => {
        if (zorunluDisiplinAlgilandi && olayDurumu === 'olaysiz') {
            setOlayDurumu('teknik_olay');
        }
    }, [zorunluDisiplinAlgilandi, olayDurumu, setOlayDurumu]);

    const ihracKaydetHandler = (
        takim: 'ev' | 'mis',
        duzenlenenIndex: number | null,
        yeniKayit: { forma: string; isim: string; lisans: string },
        yeniEkleDevam: boolean
    ) => {
        const alan = takim === 'ev' ? 'ihrac_ev' : 'ihrac_mis';
        setRaporDetay((prev: any) => {
            const mevcutDolu = (Array.isArray(prev?.[alan]) ? prev[alan] : []).filter(
                (x: any) =>
                    x &&
                    (String(x.forma || '').trim() !== '' ||
                        String(x.isim || '').trim() !== '' ||
                        String(x.lisans || '').trim() !== '')
            );
            const guncel = [...mevcutDolu];
            if (duzenlenenIndex !== null && duzenlenenIndex >= 0 && duzenlenenIndex < guncel.length) {
                guncel[duzenlenenIndex] = { ...guncel[duzenlenenIndex], ...yeniKayit };
            } else {
                guncel.push(yeniKayit);
            }
            return { ...prev, [alan]: guncel.length > 0 ? guncel : [{ forma: '', isim: '', lisans: '' }] };
        });

        if (yeniEkleDevam) {
            setIhracModal({ takim, index: null });
        } else {
            setIhracModal(null);
        }
    };

    const ihracSilHandler = (takim: 'ev' | 'mis', silIndex: number) => {
        const alan = takim === 'ev' ? 'ihrac_ev' : 'ihrac_mis';
        setRaporDetay((prev: any) => {
            const mevcutDolu = (Array.isArray(prev?.[alan]) ? prev[alan] : []).filter(
                (x: any) =>
                    x &&
                    (String(x.forma || '').trim() !== '' ||
                        String(x.isim || '').trim() !== '' ||
                        String(x.lisans || '').trim() !== '')
            );
            const kalan = mevcutDolu.filter((_: any, idx: number) => idx !== silIndex);
            return { ...prev, [alan]: kalan.length > 0 ? kalan : [{ forma: '', isim: '', lisans: '' }] };
        });
    };

    const renderSecici = (tip: 'hakem' | 'gozlemci', alan: string, etiket: string, renkSinifi = 'text-slate-400') => (
        <div className="py-2.5 first:pt-0 last:pb-0">
            <label className={`block text-[11px] font-black tracking-wider uppercase mb-1.5 ${renkSinifi}`}>{etiket}</label>
            <AkilliKisiSecici
                tip={tip}
                deger={raporDetay?.[alan] || ''}
                liste={tip === 'hakem' ? hakemListesi : gozlemciListesi}
                sehir={seciliKomiser?.sehir || aktifSehir || 'izmir'}
                tema="koyu"
                onChange={(yeniDeger) => raporDetayGuncelle(alan, yeniDeger)}
                onYeniKaydedildi={(yeniIsim) => {
                    if (tip === 'hakem') {
                        setHakemListesi((prev: string[]) =>
                            prev.some((x) => aramaNormalize(x) === aramaNormalize(yeniIsim))
                                ? prev
                                : [...prev, yeniIsim].sort((a, b) => a.localeCompare(b, 'tr-TR'))
                        );
                    } else {
                        setGozlemciListesi((prev: string[]) =>
                            prev.some((x) => aramaNormalize(x) === aramaNormalize(yeniIsim))
                                ? prev
                                : [...prev, yeniIsim].sort((a, b) => a.localeCompare(b, 'tr-TR'))
                        );
                    }
                }}
            />
        </div>
    );

    const renderIhracBolumu = (takim: 'ev' | 'mis', kulupAdi: string, liste: any[]) => {
        const isEv = takim === 'ev';
        return (
            <div
                className={`border-y-2 sm:border-2 sm:rounded-2xl px-4 py-4 transition-all ${
                    isEv
                        ? 'bg-white text-slate-950 border-slate-300 shadow-md'
                        : 'bg-[#09090b] text-white border-amber-500/80 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
                }`}
            >
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span
                                className={`text-[10px] font-black tracking-widest px-2.5 py-0.5 rounded-md uppercase ${
                                    isEv
                                        ? 'bg-slate-950 text-white'
                                        : 'bg-amber-400 text-slate-950'
                                }`}
                            >
                                {isEv ? '🏠 EV SAHİBİ' : '🚌 MİSAFİR KULÜP'}
                            </span>
                            {liste.length > 0 && (
                                <span className="bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                                    {liste.length} İHRAÇ
                                </span>
                            )}
                        </div>
                        <h5
                            className={`text-sm md:text-base font-black truncate mt-1 ${
                                isEv ? 'text-slate-950' : 'text-amber-300'
                            }`}
                        >
                            {turkceBuyukHarf(kulupAdi)}
                        </h5>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIhracModal({ takim, index: null })}
                        className={`active:scale-95 font-black text-xs px-3.5 py-2.5 rounded-xl shadow-md flex items-center gap-1.5 shrink-0 ${
                            isEv
                                ? 'bg-slate-950 hover:bg-slate-800 text-white'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                    >
                        <span>➕</span>
                        <span>{isEv ? 'EV İHRAÇ EKLE' : 'MİSAFİR İHRAÇ'}</span>
                    </button>
                </div>

                {liste.length === 0 ? (
                    <div
                        onClick={() => setIhracModal({ takim, index: null })}
                        className={`border-2 border-dashed rounded-xl py-3.5 px-3 text-center text-[11px] font-black cursor-pointer transition-colors ${
                            isEv
                                ? 'border-slate-300 hover:border-slate-500 bg-slate-100 text-slate-600'
                                : 'border-zinc-700 hover:border-amber-500/60 bg-zinc-950 text-zinc-400'
                        }`}
                    >
                        {isEv
                            ? 'Ev sahibi takımda ihraç yok. Eklemek için dokunun.'
                            : 'Misafir takımda ihraç yok. Eklemek için dokunun.'}
                    </div>
                ) : (
                    <div className="space-y-2">
                        {liste.map((item: any, idx: number) => {
                            const isimEksik = !item.isim || String(item.isim).trim() === '';
                            const lisansEksik = !item.lisans || String(item.lisans).trim() === '';
                            return (
                                <div
                                    key={`ihrac-kart-${takim}-${idx}`}
                                    onClick={() => setIhracModal({ takim, index: idx })}
                                    className={`w-full border-2 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                                        isEv
                                            ? 'bg-slate-100 hover:bg-slate-200/80 border-slate-300 text-slate-950'
                                            : 'bg-zinc-950 hover:bg-zinc-900 border-amber-500/40 text-white'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <div className="bg-red-600 text-white font-black px-2.5 py-2 rounded-lg text-center min-w-[50px] shrink-0 shadow">
                                            <span className={`block leading-tight ${String(item.forma || '').length > 3 ? 'text-[9px]' : 'text-sm'}`}>
                                                <div className="bg-red-600 text-white font-black px-2.5 py-2 rounded-lg text-center min-w-[54px] shrink-0 shadow">
                                            <span className={`block leading-tight ${String(item.forma || '').length > 3 ? 'text-[9px]' : 'text-sm'}`}>
                                                {item.forma ? (KULUBE_IHRAC_GOREVLERI.includes(item.forma) ? item.forma : `#${item.forma}`) : '?'}
                                            </span>
                                            {item.dakika && (
                                                <span className="block text-[9px] font-black text-amber-200 mt-0.5 border-t border-red-400/50 pt-0.5">
                                                    {item.dakika === 'MS' || item.dakika === 'DA' ? item.dakika : `${item.dakika}'`}
                                                </span>
                                            )}
                                        </div>
                                            </span>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div
                                                className={`text-xs md:text-sm font-black truncate ${
                                                    isimEksik
                                                        ? 'text-red-600'
                                                        : isEv
                                                        ? 'text-slate-950'
                                                        : 'text-white'
                                                }`}
                                            >
                                                {isimEksik ? '✍️ İsim Yazmak İçin Dokunun...' : item.isim}
                                            </div>
                                            <div
                                                className={`text-[11px] font-mono font-black mt-0.5 truncate ${
                                                    lisansEksik
                                                        ? isEv
                                                            ? 'text-slate-500'
                                                            : 'text-zinc-500'
                                                        : isEv
                                                        ? 'text-blue-800'
                                                        : 'text-amber-300'
                                                }`}
                                            >
                                                {lisansEksik ? 'Lisans No: Girilmedi (Dokun)' : `Lisans No: ${item.lisans}`}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                            className={`text-[10px] font-black px-2.5 py-1.5 rounded-lg border ${
                                                isEv
                                                    ? 'bg-white text-slate-900 border-slate-300'
                                                    : 'bg-zinc-900 text-amber-300 border-zinc-700'
                                            }`}
                                        >
                                            DÜZENLE
                                        </span>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                ihracSilHandler(takim, idx);
                                            }}
                                            className="bg-red-600 hover:bg-red-700 text-white text-xs font-black px-2.5 py-1.5 rounded-lg shadow"
                                            title="İhracı Sil"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    const duzenlenenIhracKaydi =
        ihracModal && ihracModal.index !== null
            ? (ihracModal.takim === 'ev' ? doluEvIhraclar[ihracModal.index] : doluMisIhraclar[ihracModal.index]) || null
            : null;

    const aktifEkRaporObj =
        yazimModal?.tip === 'ek' && yazimModal.ekId !== undefined
            ? (Array.isArray(raporDetay?.ek_raporlar) ? raporDetay.ek_raporlar : []).find((r: any) => r.id === yazimModal.ekId)
            : null;

    return (
        <div className="w-full bg-[#070b14] text-white border-t-2 border-slate-900 sm:rounded-b-2xl overflow-hidden animate-fade-in-down">
            {/* ================================================================= */}
            {/* 1. BÖLÜM: HIZLI SKOR VE MAÇ DURUMU                                 */}
            {/* ================================================================= */}
            <div className="px-3.5 py-5 sm:p-6 border-b-8 border-[#03050a]">
                <div className="flex items-center justify-between mb-4">
                    <h4 className="font-black text-white text-xs sm:text-sm tracking-widest uppercase flex items-center gap-2">
                        <span className="text-base">⚡</span> {detayliGoster ? '1. HIZLI SKOR VE MAÇ DURUMU' : 'SKOR VE OLAY BİLDİRİMİ'}
                    </h4>
                    {raporGonderilmis && (
                        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black px-2.5 py-0.5 rounded-full">
                            ✓ SKOR İLETİLDİ
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-[10px] font-black text-slate-400 tracking-widest uppercase mb-1.5">
                            MÜSABAKA DURUMU
                        </label>
                        <select
                            value={macDurumu}
                            onChange={(e: any) => {
                                const val = e.target.value;
                                setMacDurumu(val);
                                if (val === 'oynandi' && (olayDurumu === 'hava_muhalefeti' || olayDurumu === 'saha_sorunu')) {
                                    setOlayDurumu('olaysiz');
                                }
                                if ((val === 'yarida_kaldi' || val === 'oynanmadi' || val === 'takimlar_cikmadi') && olayDurumu === 'olaysiz') {
                                    setOlayDurumu('teknik_olay');
                                }
                            }}
                            className={`w-full py-3.5 px-3 border-2 rounded-xl font-black text-xs sm:text-sm text-center cursor-pointer outline-none transition-colors ${
                                macDurumu === ''
                                    ? 'bg-red-950/60 border-red-500 text-red-200'
                                    : 'bg-slate-900 border-slate-700 text-white focus:border-blue-500'
                            }`}
                        >
                            <option value="" disabled>-- MÜSABAKA DURUMUNU SEÇİNİZ --</option>
                            <option value="oynandi">MÜSABAKA TAMAMLANDI (OYNANDI)</option>
                            <option value="yarida_kaldi">MÜSABAKA YARIDA KALDI / TATİL EDİLDİ</option>
                            <option value="oynanmadi">MÜSABAKA OYNANMADI</option>
                            <option value="takimlar_cikmadi">TAKIM(LAR) SAHAYA ÇIKMADI</option>
                        </select>

                        {macDurumu === 'oynandi' && (
                            <div className="mt-3 bg-[#0c1222] border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                                <div className="flex-1 flex flex-col items-center min-w-0">
                                    <span className="text-[10px] font-black text-slate-300 mb-2 w-full text-center truncate px-1">
                                        {turkceBuyukHarf(mac?.ev_sahibi || '-')}
                                    </span>
                                    <select
                                        value={evSkor}
                                        onChange={(e: any) => setEvSkor(e.target.value)}
                                        className="w-20 h-14 text-center text-2xl font-black bg-slate-950 text-white border-2 border-slate-700 focus:border-blue-500 rounded-xl cursor-pointer outline-none"
                                    >
                                        <option value="" disabled>-</option>
                                        {skorSecenekleri.map((s: string) => (
                                            <option key={`ev-k-${s}`} value={s}>{s}</option>
                                        ))}
                                    </select>
                                </div>
                                <span className="text-2xl font-black text-slate-600">:</span>
                                <div className="flex-1 flex flex-col items-center min-w-0">
                                    <span className="text-[10px] font-black text-slate-300 mb-2 w-full text-center truncate px-1">
                                        {turkceBuyukHarf(mac?.misafir_takim || '-')}
                                    </span>
                                    <select
                                        value={misafirSkor}
                                        onChange={(e: any) => setMisafirSkor(e.target.value)}
                                        className="w-20 h-14 text-center text-2xl font-black bg-slate-950 text-white border-2 border-slate-700 focus:border-blue-500 rounded-xl cursor-pointer outline-none"
                                    >
                                        <option value="" disabled>-</option>
                                        {skorSecenekleri.map((s: string) => (
                                            <option key={`mis-k-${s}`} value={s}>{s}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        {macDurumu !== '' && macDurumu !== 'oynandi' && (
                            <div className="mt-3 bg-amber-950/40 border border-amber-700/50 rounded-xl p-3.5 text-center text-xs font-bold text-amber-200">
                                Müsabaka normal tamamlanmadığı için skor seçimi kapatılmıştır. Sebebini olay tutanağına yazınız.
                            </div>
                        )}
                    </div>

                    {getAnaKategori(mac?.kategori_adi) !== 'profesyonel' && (
                        <div>
                            <label className="block text-[10px] font-black text-slate-400 tracking-widest uppercase mb-1.5">
                                SAHA OLAY DURUMU
                            </label>
                            <div className="grid grid-cols-3 gap-2 mb-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (zorunluDisiplinAlgilandi) {
                                            alert('⛔ DİSİPLİN KİLİDİ:\n\nRaporunuzda ihraç (kırmızı kart / ikinci sarı karttan ihraç) kaydı veya ifadesi bulunduğu için bu müsabaka kesinlikle "OLAYSIZ" olarak bildirilemez!');
                                            setOlayDurumu('teknik_olay');
                                            return;
                                        }
                                        if (macDurumu === 'oynandi' || macDurumu === '') {
                                            setOlayDurumu('olaysiz');
                                        }
                                    }}
                                    disabled={macDurumu === 'yarida_kaldi' || macDurumu === 'oynanmadi' || macDurumu === 'takimlar_cikmadi'}
                                    className={`py-3 px-2 rounded-xl font-black border-2 text-xs transition-all min-h-[58px] flex flex-col items-center justify-center ${
                                        macDurumu === 'yarida_kaldi' || macDurumu === 'oynanmadi' || macDurumu === 'takimlar_cikmadi' || zorunluDisiplinAlgilandi
                                            ? 'opacity-40 bg-slate-900 border-slate-800 text-slate-500'
                                            : olayDurumu === 'olaysiz'
                                            ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                                            : 'bg-slate-900 border-slate-800 text-slate-400'
                                    }`}
                                >
                                    <span>{zorunluDisiplinAlgilandi ? '🔒 OLAYSIZ' : 'OLAYSIZ'}</span>
                                    {zorunluDisiplinAlgilandi && <span className="text-[8px] text-amber-400 mt-0.5">İHRAÇ VAR</span>}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOlayDurumu('teknik_olay')}
                                    className={`py-3 px-2 rounded-xl font-black border-2 transition-all min-h-[58px] flex flex-col items-center justify-center ${
                                        olayDurumu === 'teknik_olay'
                                            ? 'bg-amber-600 border-amber-400 text-white shadow-md'
                                            : 'bg-slate-900 border-slate-800 text-slate-400'
                                    }`}
                                >
                                    <span className="text-xs">TEKNİK</span>
                                    <span className="text-[9px] opacity-85">(İhraç vb.)</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOlayDurumu('emniyetlik_olay')}
                                    className={`py-3 px-2 rounded-xl font-black border-2 transition-all min-h-[58px] flex flex-col items-center justify-center ${
                                        olayDurumu === 'emniyetlik_olay'
                                            ? 'bg-red-600 border-red-400 text-white shadow-md'
                                            : 'bg-slate-900 border-slate-800 text-slate-400'
                                    }`}
                                >
                                    <span className="text-xs">EMNİYET</span>
                                    <span className="text-[9px] opacity-85">(Kavga vb.)</span>
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => { if (macDurumu !== 'oynandi') setOlayDurumu('hava_muhalefeti'); }}
                                    disabled={macDurumu === 'oynandi'}
                                    className={`py-2.5 px-2 rounded-xl font-black border text-[10px] ${
                                        macDurumu === 'oynandi'
                                            ? 'opacity-30 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-600'
                                            : olayDurumu === 'hava_muhalefeti'
                                            ? 'bg-blue-600 border-blue-400 text-white'
                                            : 'bg-slate-900 border-slate-800 text-slate-400'
                                    }`}
                                >
                                    ☁️ HAVA MUHALEFETİ
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { if (macDurumu !== 'oynandi') setOlayDurumu('saha_sorunu'); }}
                                    disabled={macDurumu === 'oynandi'}
                                    className={`py-2.5 px-2 rounded-xl font-black border text-[10px] ${
                                        macDurumu === 'oynandi'
                                            ? 'opacity-30 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-600'
                                            : olayDurumu === 'saha_sorunu'
                                            ? 'bg-blue-600 border-blue-400 text-white'
                                            : 'bg-slate-900 border-slate-800 text-slate-400'
                                    }`}
                                >
                                    🏟️ TESİS SORUNU
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* OLAYLI MAÇSA VEYA DETAYLI RAPOR YOKSA HIZLI NOT ÖNİZLEME TETİKLEYİCİSİ */}
                {(!detayliGoster || olayDurumu !== 'olaysiz' || (macDurumu !== '' && macDurumu !== 'oynandi')) && (
                    <div
                        onClick={() =>
                            setYazimModal({
                                tip: 'ana',
                                baslik: 'SAHA OLAYLARI VE TUTANAK METNİ',
                                ekId: undefined
                            })
                        }
                        className={`mt-4 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                            olayDurumu !== 'olaysiz' && ortakOlayMetni.trim() === ''
                                ? 'bg-red-950/40 border-red-500/80'
                                : 'bg-[#0c1222] border-slate-800 hover:border-amber-500/60'
                        }`}
                    >
                        <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-black tracking-widest text-amber-400 uppercase">
                                ✍️ OLAY AÇIKLAMASI / SİSTEM NOTU (YAZMAK İÇİN DOKUNUN)
                            </span>
                            <span className="bg-amber-500/20 text-amber-300 text-[10px] font-black px-2 py-0.5 rounded">
                                TAM EKRAN AÇ ›
                            </span>
                        </div>
                        <p className={`text-xs leading-relaxed line-clamp-2 ${ortakOlayMetni.trim() ? 'text-slate-200 font-serif' : 'text-slate-500 font-bold'}`}>
                            {ortakOlayMetni.trim() || 'Olaylı veya tamamlanmayan müsabaka bildirdiniz. Olay özetini tam ekranda yazmak için buraya dokunun...'}
                        </p>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => skorRaporunuGonder(mac.id, 'hizli')}
                    disabled={skorKaydediliyor}
                    className={`w-full mt-4 py-4 rounded-xl font-black text-xs sm:text-sm tracking-widest shadow-lg transition-all ${
                        macDurumu === ''
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white'
                    }`}
                >
                    {skorKaydediliyor
                        ? '⚙️ GÖNDERİLİYOR...'
                        : raporGonderilmis
                        ? (detayliGoster ? '💾 HIZLI SKORU GÜNCELLE' : '💾 SKORU GÜNCELLE')
                        : (detayliGoster ? '🚀 HIZLI SKORU YÖNETİME İLET' : '🚀 YÖNETİME İLET')}
                </button>
            </div>

            {/* ================================================================= */}
            {/* 2. BÖLÜM: DETAYLI RESMİ RAPOR STÜDYOSU (SIFIRA SIFIR TAM GENİŞLİK) */}
            {/* ================================================================= */}
            {detayliGoster && (
                <div className={`divide-y-8 divide-[#03050a] ${macDurumu === '' ? 'opacity-40 pointer-events-none' : ''}`}>
                    {/* 2A. HAKEM, GÖZLEMCİ, SAĞLIK VE EMNİYET */}
                    <div className="px-3.5 py-5 sm:p-6">
                        <h4 className="font-black text-blue-400 text-xs sm:text-sm tracking-widest uppercase mb-4 flex items-center gap-2">
                            <span>⚖️</span> 2. HAKEM, GÖZLEMCİ VE SAHA PERSONELİ
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 divide-y md:divide-y-0 divide-slate-800/70">
                            {renderSecici('hakem', 'hakem', 'ORTA HAKEM', 'text-blue-300')}
                            {hakemModu !== 'tek_hakem' && (
                                <>
                                    {renderSecici('hakem', 'y_hakem_1', '1. YARDIMCI HAKEM', 'text-slate-300')}
                                    {renderSecici('hakem', 'y_hakem_2', '2. YARDIMCI HAKEM', 'text-slate-300')}
                                </>
                            )}
                            {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') &&
                                renderSecici('hakem', 'hakem_4', '4. HAKEM', 'text-slate-300')}
                            {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'uc_ve_gozlemci') &&
                                renderSecici('gozlemci', 'gozlemci', 'MÜSABAKA GÖZLEMCİSİ', 'text-purple-300')}
                        </div>

                        {/* SAĞLIK & EMNİYET BÜYÜK DOKUNMATİK SEGMENTLER */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 pt-5 border-t border-slate-800">
                            {/* SAĞLIK */}
                            <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-black text-emerald-400 tracking-wider">🏥 SAĞLIK GÖREVLİSİ</span>
                                    <div className="grid grid-cols-2 gap-1.5 w-40">
                                        <button
                                            type="button"
                                            onClick={() => raporDetayGuncelle('saglik', 'var')}
                                            className={`py-2 rounded-lg font-black text-xs border transition-all ${
                                                raporDetay?.saglik === 'var'
                                                    ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                            }`}
                                        >
                                            ✓ VAR
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => raporDetayGuncelle('saglik', 'yok')}
                                            className={`py-2 rounded-lg font-black text-xs border transition-all ${
                                                raporDetay?.saglik === 'yok'
                                                    ? 'bg-red-600 border-red-400 text-white shadow'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                            }`}
                                        >
                                            ✕ YOK
                                        </button>
                                    </div>
                                </div>
                                {raporDetay?.saglik === 'var' && (
                                    <div className="mt-3 space-y-2 pt-3 border-t border-slate-800/80">
                                        <input
                                            type="text"
                                            value={raporDetay?.saglik_adi || ''}
                                            onChange={(e: any) => raporDetayGuncelle('saglik_adi', turkceBuyukHarf(e.target.value))}
                                            placeholder="Sağlıkçı Adı Soyadı (Opsiyonel)"
                                            className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 text-white text-sm font-bold px-3.5 py-3 rounded-xl outline-none"
                                        />
                                        <input
                                            type="tel"
                                            inputMode="tel"
                                            value={raporDetay?.saglik_telefon || ''}
                                            onChange={(e: any) => raporDetayGuncelle('saglik_telefon', e.target.value)}
                                            placeholder="Telefon Numarası (Opsiyonel)"
                                            className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 text-white text-sm font-bold px-3.5 py-3 rounded-xl outline-none"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* EMNİYET */}
                            <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-black text-blue-400 tracking-wider">🚓 EMNİYET GÜCÜ</span>
                                    <div className="grid grid-cols-2 gap-1.5 w-40">
                                        <button
                                            type="button"
                                            onClick={() => raporDetayGuncelle('guvenlik', 'var')}
                                            className={`py-2 rounded-lg font-black text-xs border transition-all ${
                                                raporDetay?.guvenlik === 'var'
                                                    ? 'bg-blue-600 border-blue-400 text-white shadow'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                            }`}
                                        >
                                            ✓ VAR
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => raporDetayGuncelle('guvenlik', 'yok')}
                                            className={`py-2 rounded-lg font-black text-xs border transition-all ${
                                                raporDetay?.guvenlik === 'yok'
                                                    ? 'bg-red-600 border-red-400 text-white shadow'
                                                    : 'bg-slate-950 border-slate-800 text-slate-400'
                                            }`}
                                        >
                                            ✕ YOK
                                        </button>
                                    </div>
                                </div>
                                {raporDetay?.guvenlik === 'var' && (
                                    <div className="mt-3 space-y-2 pt-3 border-t border-slate-800/80">
                                        <input
                                            type="text"
                                            value={raporDetay?.guvenlik_amiri || ''}
                                            onChange={(e: any) => raporDetayGuncelle('guvenlik_amiri', turkceBuyukHarf(e.target.value))}
                                            placeholder="Güvenlik Amiri Adı Soyadı (Opsiyonel)"
                                            className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 text-white text-sm font-bold px-3.5 py-3 rounded-xl outline-none"
                                        />
                                        <input
                                            type="tel"
                                            inputMode="tel"
                                            value={raporDetay?.guvenlik_telefon || ''}
                                            onChange={(e: any) => raporDetayGuncelle('guvenlik_telefon', e.target.value)}
                                            placeholder="Telefon Numarası (Opsiyonel)"
                                            className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 text-white text-sm font-bold px-3.5 py-3 rounded-xl outline-none"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 2B. İHRAÇLAR (KIRMIZI KARTLAR) — TAM EKRAN STÜDYO TETİKLEYİCİLİ */}
                    {raporTuru === 'amator' && (
                        <div className="py-5 sm:p-6">
                            <div className="px-3.5 sm:px-0 mb-3 flex items-center justify-between">
                                <h4 className="font-black text-red-400 text-xs sm:text-sm tracking-widest uppercase flex items-center gap-2">
                                    <span className="inline-block w-3 h-4 bg-red-600 rounded-sm"></span>
                                    <span>3. İHRAÇLAR (KIRMIZI KARTLAR)</span>
                                </h4>
                                <span className="text-[10px] font-bold text-slate-400">Tam ekran giriş</span>
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                {renderIhracBolumu('ev', mac?.ev_sahibi || 'EV SAHİBİ', doluEvIhraclar)}
                                {renderIhracBolumu('mis', mac?.misafir_takim || 'MİSAFİR KULÜP', doluMisIhraclar)}
                            </div>
                        </div>
                    )}

                    {/* 2C. RESMİ SAHA OLAYLARI VE TUTANAK METNİ — TAM EKRAN EDİTÖR TETİKLEYİCİLİ */}
                    <div className="px-3.5 py-5 sm:p-6">
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <h4 className="font-black text-amber-400 text-xs sm:text-sm tracking-widest uppercase">
                                {raporTuru === 'amator' ? '4. SAHA OLAYLARI VE RESMİ TUTANAK' : '3. MÜSABAKA OLAYLARI VE AÇIKLAMA'}
                            </h4>
                            <span className="bg-slate-900 border border-slate-800 text-amber-300 text-[10px] font-black px-2.5 py-0.5 rounded-full">
                                {ortakOlayMetni.length} Karakter
                            </span>
                        </div>

                        <div
                            onClick={() =>
                                setYazimModal({
                                    tip: 'ana',
                                    baslik: 'RESMİ SAHA KOMİSERİ TUTANAĞI',
                                    ekId: undefined
                                })
                            }
                            className="w-full bg-[#0c1222] hover:bg-slate-900 border-2 border-slate-800 hover:border-amber-500/70 rounded-2xl p-4 cursor-pointer transition-all"
                        >
                            {ortakOlayMetni.trim() !== '' ? (
                                <div className="font-serif text-sm text-amber-100 leading-relaxed whitespace-pre-wrap line-clamp-6">
                                    {ortakOlayMetni}
                                </div>
                            ) : (
                                <div className="py-4 text-center text-slate-400 text-xs font-bold">
                                    Henüz olay metni girilmedi. Müsabaka olaysız ise boş bırakabilir, olay yaşandıysa tam ekran tutanak defterini açmak için dokunabilirsiniz.
                                </div>
                            )}
                            <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between">
                                <span className="text-[10px] font-bold text-slate-400">
                                    {ortakOlayMetni.length > 1300 ? '📄 Çok sayfalı A4 akışı otomatik aktif' : 'Tam ekranda rahat yazım modu'}
                                </span>
                                <span className="bg-amber-600 hover:bg-amber-500 text-white font-black text-xs px-3.5 py-2 rounded-xl shadow">
                                    ✍️ {ortakOlayMetni.trim() ? 'METNİ TAM EKRAN DÜZENLE' : 'TAM EKRANDA YAZ'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* 2D. GELİŞİM VE KADIN LİGLERİ EVRAK & KONTROL LİSTESİ */}
                    {raporTuru === 'gelisim' && (
                        <div className="px-3.5 py-5 sm:p-6 space-y-5">
                            <h4 className="font-black text-purple-400 text-xs sm:text-sm tracking-widest uppercase">
                                4. GELİŞİM / KADIN LİGİ EVRAKLAR VE SAHA KONTROLÜ
                            </h4>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {/* EV SAHİBİ EVRAKLAR */}
                                <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-4">
                                    <h5 className="font-black text-xs text-blue-400 uppercase mb-3 truncate">
                                        🏠 EV SAHİBİ: {turkceBuyukHarf(mac?.ev_sahibi)}
                                    </h5>
                                    <label className="cursor-pointer w-full bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/50 py-3 rounded-xl text-xs font-black tracking-wider flex items-center justify-center gap-2 mb-3">
                                        <span>⚡ AKILLI PDF (ESAME + TEKNİK) YÜKLE</span>
                                        <input type="file" accept="application/pdf" className="hidden" onChange={(e) => handleAkilliPdfYukle('ev', e)} />
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {[
                                            { key: 'gelisim_ev_esame', label: '📸 ESAME (ZORUNLU)' },
                                            { key: 'gelisim_ev_teknik', label: '📸 TEKNİK (ZORUNLU)' },
                                            { key: 'gelisim_ev_yayin', label: '📹 YAYIN İZNİ' },
                                            { key: 'gelisim_ev_foto', label: '📸 FOTO İZNİ' }
                                        ].map((item) => {
                                            const yuklu = Boolean(ekRaporFotolar[item.key] || ekRaporDosyalar[item.key]);
                                            return (
                                                <label
                                                    key={item.key}
                                                    className={`cursor-pointer py-3 px-2 rounded-xl text-[10px] font-black text-center border transition-all ${
                                                        yuklu
                                                            ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                                                            : 'bg-slate-950 border-slate-800 text-slate-300'
                                                    }`}
                                                >
                                                    {item.label} {yuklu ? '✅' : ''}
                                                    <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => handleFotoYukle(item.key, e)} />
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* MİSAFİR EVRAKLAR */}
                                <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-4">
                                    <h5 className="font-black text-xs text-amber-400 uppercase mb-3 truncate">
                                        🚌 MİSAFİR: {turkceBuyukHarf(mac?.misafir_takim)}
                                    </h5>
                                    <label className="cursor-pointer w-full bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/50 py-3 rounded-xl text-xs font-black tracking-wider flex items-center justify-center gap-2 mb-3">
                                        <span>⚡ AKILLI PDF (ESAME + TEKNİK) YÜKLE</span>
                                        <input type="file" accept="application/pdf" className="hidden" onChange={(e) => handleAkilliPdfYukle('mis', e)} />
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {[
                                            { key: 'gelisim_mis_esame', label: '📸 ESAME (ZORUNLU)' },
                                            { key: 'gelisim_mis_teknik', label: '📸 TEKNİK (ZORUNLU)' },
                                            { key: 'gelisim_mis_yayin', label: '📹 YAYIN İZNİ' },
                                            { key: 'gelisim_mis_foto', label: '📸 FOTO İZNİ' }
                                        ].map((item) => {
                                            const yuklu = Boolean(ekRaporFotolar[item.key] || ekRaporDosyalar[item.key]);
                                            return (
                                                <label
                                                    key={item.key}
                                                    className={`cursor-pointer py-3 px-2 rounded-xl text-[10px] font-black text-center border transition-all ${
                                                        yuklu
                                                            ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                                                            : 'bg-slate-950 border-slate-800 text-slate-300'
                                                    }`}
                                                >
                                                    {item.label} {yuklu ? '✅' : ''}
                                                    <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => handleFotoYukle(item.key, e)} />
                                                </label>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* SAĞLIK VE SEDYECİ KARTLARI */}
                            <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-4">
                                <h5 className="font-black text-[11px] text-emerald-400 uppercase mb-3">🏥 SAĞLIK VE SAHA GÖREVLİ KARTLARI (OPSİYONEL)</h5>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                                    {[
                                        { key: 'gelisim_saglik', label: '👨‍⚕️ DOKTOR KARTI' },
                                        { key: 'gelisim_att', label: '🚑 ATT KARTI' },
                                        { key: 'gelisim_sedyeci1', label: '🦽 1. SEDYECİ' },
                                        { key: 'gelisim_sedyeci2', label: '🦽 2. SEDYECİ' }
                                    ].map((item) => {
                                        const yuklu = Boolean(ekRaporFotolar[item.key] || ekRaporDosyalar[item.key]);
                                        return (
                                            <label
                                                key={item.key}
                                                className={`cursor-pointer py-3 px-2 rounded-xl text-[10px] font-black text-center border ${
                                                    yuklu
                                                        ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                                                        : 'bg-slate-950 border-slate-800 text-slate-400'
                                                }`}
                                            >
                                                {item.label} {yuklu ? '✅' : ''}
                                                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => handleFotoYukle(item.key, e)} />
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* ORGANİZASYON VE TEKNİK EVET/HAYIR LİSTESİ */}
                            <div className="bg-[#0c1222] border border-slate-800 rounded-2xl p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
                                    <span className="text-xs font-black text-white">ORGANİZASYON VE TEKNİK KONTROLLER</span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            [
                                                ...gelisimOrganizasyon.map((x: any) => x.id),
                                                ...gelisimTeknik.map((x: any) => x.id),
                                                'isim_listeleri',
                                                'forma_setleri',
                                                'wc_hijyen',
                                                'soyunma_odasi_kisitlama',
                                                'misafir_tribun_yer'
                                            ].forEach((k) => gelisimGuncelle(k, 'evet'));
                                        }}
                                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black px-3 py-1.5 rounded-lg shadow"
                                    >
                                        ✓ TÜMÜNÜ EVET İŞARETLE
                                    </button>
                                </div>

                                <div className="divide-y divide-slate-800/80">
                                    {[
                                        ...gelisimOrganizasyon,
                                        ...gelisimTeknik,
                                        { id: 'isim_listeleri', text: 'İsim ve Akreditasyon Listeleri Kontrol Edildi mi?' },
                                        { id: 'forma_setleri', text: 'Takımlar Koyu ve Açık Renk Forma Setlerini Getirdi mi?' },
                                        { id: 'wc_hijyen', text: "Stadyum WC'leri Hijyenik mi?" },
                                        { id: 'soyunma_odasi_kisitlama', text: 'Soyunma Odası Akreditasyon Kısıtlaması Hatırlatıldı mı?' },
                                        { id: 'misafir_tribun_yer', text: 'Misafir Yöneticilere Tribünde Uygun Yer Ayrıldı mı?' }
                                    ].map((soru: any) => (
                                        <div key={soru.id} className="py-2.5 flex items-center justify-between gap-3">
                                            <span className="text-xs text-slate-200 font-medium flex-1">{soru.text}</span>
                                            <div className="flex gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => gelisimGuncelle(soru.id, 'evet')}
                                                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black border ${
                                                        raporDetay?.gelisim_sorular?.[soru.id] === 'evet'
                                                            ? 'bg-emerald-600 border-emerald-400 text-white'
                                                            : 'bg-slate-950 border-slate-800 text-slate-500'
                                                    }`}
                                                >
                                                    EVET
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => gelisimGuncelle(soru.id, 'hayir')}
                                                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black border ${
                                                        raporDetay?.gelisim_sorular?.[soru.id] === 'hayir'
                                                            ? 'bg-red-600 border-red-400 text-white'
                                                            : 'bg-slate-950 border-slate-800 text-slate-500'
                                                    }`}
                                                >
                                                    HAYIR
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-800">
                                    <input
                                        type="text"
                                        value={raporDetay?.gelisim_sorular?.degerlendirme || ''}
                                        onChange={(e: any) => gelisimGuncelle('degerlendirme', e.target.value)}
                                        placeholder="Müsabaka sonu değerlendirmesi (Varsa)..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                    <input
                                        type="text"
                                        value={raporDetay?.gelisim_sorular?.misafir_gelis_gidis || ''}
                                        onChange={(e: any) => gelisimGuncelle('misafir_gelis_gidis', e.target.value)}
                                        placeholder="Misafir takım geliş-gidiş şekli (Otobüs vb.)..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        value={raporDetay?.gelisim_sorular?.guvenlik_sayisi || ''}
                                        onChange={(e: any) => gelisimGuncelle('guvenlik_sayisi', e.target.value)}
                                        placeholder="Görevli resmi güvenlik sayısı..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                    <input
                                        type="text"
                                        value={raporDetay?.gelisim_sorular?.isletimsel_1 || ''}
                                        onChange={(e: any) => gelisimGuncelle('isletimsel_1', e.target.value)}
                                        placeholder="1. Saha / İşletimsel eksiklik (Varsa)..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                    <input
                                        type="text"
                                        value={raporDetay?.gelisim_sorular?.isletimsel_2 || ''}
                                        onChange={(e: any) => gelisimGuncelle('isletimsel_2', e.target.value)}
                                        placeholder="2. Saha / İşletimsel eksiklik (Varsa)..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                    <input
                                        type="text"
                                        value={raporDetay?.gelisim_sorular?.olumsuz_diger || ''}
                                        onChange={(e: any) => gelisimGuncelle('olumsuz_diger', e.target.value)}
                                        placeholder="Olumlu bulunmayan diğer hususlar (Varsa)..."
                                        className="w-full bg-slate-950 border border-slate-800 text-white text-xs font-bold px-3.5 py-3 rounded-xl outline-none"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 2E. FOTOĞRAFLI EK RAPORLAR VE A4 ÖNİZLEME / GÖNDERİM */}
                    <div className="px-3.5 py-5 sm:p-6 space-y-4">
                        {((raporDetay && Array.isArray(raporDetay.ek_raporlar)) ? raporDetay.ek_raporlar : []).map((ekRapor: any, index: number) => {
                            const f1 = ekRaporFotolar[`${ekRapor.id}_1`] || ekRaporFotolar[ekRapor.id] || ekRapor.foto_url_1 || ekRapor.foto_url;
                            const f2 = ekRaporFotolar[`${ekRapor.id}_2`] || ekRapor.foto_url_2;
                            return (
                                <div key={ekRapor.id} className="bg-[#0c1222] border border-indigo-500/50 rounded-2xl p-4">
                                    <div className="flex items-center justify-between mb-3">
                                        <h5 className="font-black text-xs text-indigo-300 tracking-widest uppercase">
                                            📸 FOTOĞRAFLI EK RAPOR (EK-{index + 1})
                                        </h5>
                                        <button
                                            type="button"
                                            onClick={() => ekRaporSil(ekRapor.id)}
                                            className="bg-red-950 hover:bg-red-800 text-red-200 px-3 py-1 rounded-lg text-[10px] font-black border border-red-800"
                                        >
                                            ✕ EK RAPORU SİL
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 mb-3">
                                        <label className={`cursor-pointer rounded-xl p-3 border text-center flex flex-col items-center justify-center gap-1.5 min-h-[88px] ${f1 ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                                            {f1 ? <img src={f1 as string} alt="Kanıt 1" className="h-12 object-contain rounded" /> : <span className="text-xl">📸</span>}
                                            <span className="text-[10px] font-black">{f1 ? '1. FOTO DEĞİŞTİR ✅' : '1. FOTOĞRAF SEÇ'}</span>
                                            <input type="file" accept="image/*" className="hidden" onChange={(e: any) => handleFotoYukle(`${ekRapor.id}_1`, e)} />
                                        </label>
                                        <label className={`cursor-pointer rounded-xl p-3 border text-center flex flex-col items-center justify-center gap-1.5 min-h-[88px] ${f2 ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                                            {f2 ? <img src={f2 as string} alt="Kanıt 2" className="h-12 object-contain rounded" /> : <span className="text-xl">📸</span>}
                                            <span className="text-[10px] font-black">{f2 ? '2. FOTO DEĞİŞTİR ✅' : '2. FOTO (OPSİYONEL)'}</span>
                                            <input type="file" accept="image/*" className="hidden" onChange={(e: any) => handleFotoYukle(`${ekRapor.id}_2`, e)} />
                                        </label>
                                    </div>

                                    <div
                                        onClick={() =>
                                            setYazimModal({
                                                tip: 'ek',
                                                ekId: ekRapor.id,
                                                baslik: `EK RAPOR (EK-${index + 1}) AÇIKLAMASI`
                                            })
                                        }
                                        className="w-full bg-slate-950 hover:bg-slate-900 border border-slate-700 hover:border-indigo-400 rounded-xl p-3.5 cursor-pointer"
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-[10px] font-black text-indigo-300">✍️ EK RAPOR METNİ</span>
                                            <span className="text-[10px] font-black text-indigo-400">TAM EKRANDA YAZ ›</span>
                                        </div>
                                        <p className={`text-xs line-clamp-3 ${ekRapor.text ? 'text-slate-200' : 'text-slate-500 font-bold'}`}>
                                            {ekRapor.text || 'Ek rapor açıklamasını tam ekranda yazmak için dokunun...'}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}

                        <button
                            type="button"
                            onClick={ekRaporEkle}
                            className="w-full bg-indigo-950/60 hover:bg-indigo-900/70 text-indigo-200 border border-indigo-700/60 font-black py-3.5 rounded-xl text-xs tracking-widest flex items-center justify-center gap-2"
                        >
                            <span>➕</span> FOTOĞRAFLI YENİ EK RAPOR İLAVE ET
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                if (macDurumu === '') {
                                    alert('⚠️ Lütfen önce 1. Bölümden Müsabaka Durumunu seçiniz!');
                                    return;
                                }
                                if (macDurumu === 'oynandi' && (evSkor === '' || misafirSkor === '')) {
                                    alert('⚠️ Lütfen önce müsabaka skorunu giriniz!');
                                    return;
                                }
                                const hakemVePersonelEksikleri = detayliRaporHakemEksikleriBul(mac?.kategori_adi, raporDetay);
                                if (hakemVePersonelEksikleri.length > 0) {
                                    alert(
                                        '⛔ HAKEM VE GÖREVLİ BİLGİLERİ ZORUNLUDUR!\n\n' +
                                        'Hakem bilgileri girilmeden rapor önizlenemez ve yönetime gönderilemez. Lütfen aşağıdaki eksik alanları doldurunuz:\n\n' +
                                        hakemVePersonelEksikleri.map((e) => '❌ ' + e).join('\n')
                                    );
                                    return;
                                }
                                setOnizlemeModu(true);
                            }}
                            className="w-full bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-black py-4.5 py-4 rounded-2xl shadow-[0_8px_25px_rgba(37,99,235,0.45)] text-xs sm:text-sm tracking-widest border border-blue-400 flex items-center justify-center gap-2"
                        >
                            <span className="text-lg">📄</span> GİRİŞİ TAMAMLA VE A4 RAPORU ÖNİZLE
                        </button>
                    </div>
                </div>
            )}

            {/* TAM EKRAN A4 RESMİ ÖNİZLEME VE ONAY MODALI */}
            {onizlemeModu && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[99990] bg-slate-950/95 flex flex-col backdrop-blur-md">
                    <div className="flex justify-between items-center px-4 py-3.5 border-b border-slate-800 bg-slate-900 shadow-lg shrink-0">
                        <h4 className="font-black text-white text-xs sm:text-base tracking-widest flex items-center gap-2">
                            <span className="text-xl">📄</span> RESMİ A4 RAPOR ÖNİZLEME
                        </h4>
                        <button
                            type="button"
                            onClick={() => setOnizlemeModu(false)}
                            className="bg-slate-800 hover:bg-slate-700 text-white px-3.5 py-2 rounded-xl font-black text-xs border border-slate-600"
                        >
                            ✕ DÜZENLEMEYE DÖN
                        </button>
                    </div>

                    <div className="flex-1 overflow-auto p-2 sm:p-8 custom-scrollbar flex flex-col items-center">
                        <div className="w-full max-w-none md:max-w-max shadow-2xl transform origin-top mx-auto">
                            {renderTffRaporu(mac, 'aktif')}
                        </div>
                    </div>

                    <div className="p-3.5 sm:p-5 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row gap-2.5 sm:gap-4 justify-center shrink-0">
                        <button
                            type="button"
                            onClick={() => tffTutanakIndir(mac, 'aktif')}
                            className="bg-slate-800 hover:bg-slate-700 text-white font-black py-3.5 px-7 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 tracking-widest border border-slate-700"
                        >
                            🖨️ RESMİ PDF İNDİR / YAZDIR
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                skorRaporunuGonder(mac.id, 'detayli');
                                setOnizlemeModu(false);
                            }}
                            disabled={skorKaydediliyor}
                            className={`text-white font-black py-4 px-10 rounded-xl shadow-lg text-xs sm:text-sm flex items-center justify-center gap-2 tracking-widest disabled:opacity-70 border ${
                                detayliGonderilmis
                                    ? 'bg-amber-600 hover:bg-amber-500 border-amber-400'
                                    : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400'
                            }`}
                        >
                            {skorKaydediliyor
                                ? '⚙️ İŞLENİYOR...'
                                : detayliGonderilmis
                                ? '💾 RAPORU GÜNCELLE'
                                : '🚀 YÖNETİME İLET (ONAYLA)'}
                        </button>
                    </div>
                </div>,
                document.body
            )}

            {/* TAM EKRAN İHRAÇ GİRİŞ STÜDYOSU */}
            <IhracGirisStudyosuModal
                acik={Boolean(ihracModal)}
                kulupAdi={ihracModal?.takim === 'mis' ? (mac?.misafir_takim || 'MİSAFİR KULÜP') : (mac?.ev_sahibi || 'EV SAHİBİ KULÜP')}
                takimTipi={ihracModal?.takim || 'ev'}
                mevcutKayit={duzenlenenIhracKaydi}
                duzenlemeMi={ihracModal?.index !== null && ihracModal?.index !== undefined}
                onKapat={() => setIhracModal(null)}
                onKaydet={(yeniKayit, yeniEkleDevam) => {
                    if (!ihracModal) return;
                    ihracKaydetHandler(ihracModal.takim, ihracModal.index, yeniKayit, yeniEkleDevam);
                }}
                onSil={
                    ihracModal && ihracModal.index !== null
                        ? () => ihracSilHandler(ihracModal.takim, ihracModal.index as number)
                        : undefined
                }
            />

            {/* TAM EKRAN OLAY & EK RAPOR YAZIM STÜDYOSU */}
            <TutanakYazimStudyosuModal
                acik={Boolean(yazimModal)}
                baslik={yazimModal?.baslik || 'TUTANAK METNİ'}
                altBaslik={`${turkceBuyukHarf(mac?.ev_sahibi || '')} - ${turkceBuyukHarf(mac?.misafir_takim || '')}`}
                baslangicMetni={
                    yazimModal?.tip === 'ek'
                        ? String(aktifEkRaporObj?.text || '')
                        : ortakOlayMetni
                }
                onKapat={() => setYazimModal(null)}
                onKaydet={(yeniMetin) => {
                    if (yazimModal?.tip === 'ek' && yazimModal.ekId !== undefined) {
                        ekRaporGuncelle(yazimModal.ekId, yeniMetin);
                    } else {
                        handleHizliNotChange(yeniMetin);
                        raporDetayGuncelle('tff_not', yeniMetin);
                    }
                }}
            />
        </div>
    );
};

interface GonderimAnimasyonDurumu {
    aktif: boolean;
    asama: 'yukleniyor' | 'tamamlandi';
    kayitTuru: 'hizli' | 'detayli';
    evSahibi: string;
    misafir: string;
    skorMetni: string;
    baslik: string;
    altMesaj: string;
    whatsappRehberNotu?: string;
    whatsappMetni?: string;
}

const GonderimAnimasyonModal = ({
    durum,
    onKapat
}: {
    durum: GonderimAnimasyonDurumu | null;
    onKapat: () => void;
}) => {
    const [yuzde, setYuzde] = useState(0);
    const [wpKopyalandi, setWpKopyalandi] = useState(false);

    useEffect(() => {
        if (!durum?.aktif) {
            setYuzde(0);
            setWpKopyalandi(false);
            return;
        }
        if (durum.asama === 'tamamlandi') {
            setYuzde(100);
            return;
        }

        setYuzde(0);
        setWpKopyalandi(false);
        const baslangic = performance.now();
        const toplamSure = 2850; // ~2.85 saniyede 0'dan 99'a akıcı sayım

        const interval = setInterval(() => {
            const gecen = performance.now() - baslangic;
            const oran = Math.min(1, gecen / toplamSure);
            const yumusakOran = 1 - Math.pow(1 - oran, 1.55);
            const yeniDeger = Math.min(99, Math.floor(yumusakOran * 100));
            setYuzde(yeniDeger);
        }, 30);

        return () => clearInterval(interval);
    }, [durum?.aktif, durum?.asama]);

    if (!durum?.aktif || typeof document === 'undefined') return null;

    const tamamMi = durum.asama === 'tamamlandi';
    const gosterilenYuzde = tamamMi ? 100 : yuzde;
    const yaricap = 52;
    const cevre = 2 * Math.PI * yaricap;
    const dashOffset = cevre - (gosterilenYuzde / 100) * cevre;

    let canliDurumNotu = 'Müsabaka verileri doğrulanıyor...';
    if (tamamMi) {
        canliDurumNotu = durum.altMesaj;
    } else if (gosterilenYuzde >= 75) {
        canliDurumNotu = 'Şube Yönetim Merkezine şifreli olarak işleniyor...';
    } else if (gosterilenYuzde >= 35) {
        canliDurumNotu =
            durum.kayitTuru === 'detayli'
                ? 'TFF resmi tutanağı ve ek evraklar paketleniyor...'
                : 'Müsabaka skoru ve saha durumu paketleniyor...';
    }

    const vurguRenk = tamamMi
        ? '#10b981'
        : durum.kayitTuru === 'detayli'
        ? '#3b82f6'
        : '#f59e0b';

    const whatsappMetniniKopyala = async () => {
        if (!durum.whatsappMetni) return;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(durum.whatsappMetni);
            } else {
                const gecici = document.createElement('textarea');
                gecici.value = durum.whatsappMetni;
                gecici.style.position = 'fixed';
                gecici.style.opacity = '0';
                document.body.appendChild(gecici);
                gecici.focus();
                gecici.select();
                document.execCommand('copy');
                document.body.removeChild(gecici);
            }
            setWpKopyalandi(true);
        } catch (e) {
            alert('Kopyalama başarısız oldu, lütfen kart üzerindeki butondan deneyiniz.');
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[100000] bg-black/90 backdrop-blur-md flex items-center justify-center p-3.5 font-sans select-none overflow-y-auto">
            <div
                className={`w-full max-w-md rounded-3xl p-5 sm:p-6 text-center shadow-2xl border-2 transition-all duration-300 my-auto ${
                    tamamMi
                        ? 'bg-[#061a14] border-emerald-500 shadow-[0_0_50px_rgba(16,185,129,0.3)]'
                        : 'bg-[#080d1a] border-slate-700 shadow-[0_0_50px_rgba(0,0,0,0.9)]'
                }`}
            >
                {/* ÜST ROZET */}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-700 mb-4">
                    <span className={`w-2 h-2 rounded-full ${tamamMi ? 'bg-emerald-400' : 'bg-amber-400 animate-ping'}`}></span>
                    <span className="text-[10px] font-black tracking-widest text-slate-300 uppercase">
                        {tamamMi
                            ? 'İLETİM ONAYLANDI'
                            : durum.kayitTuru === 'detayli'
                            ? 'RESMİ TUTANAK AKTARIMI'
                            : 'CANLI SKOR AKTARIMI'}
                    </span>
                </div>

                {/* DAİRESEL SAYAÇ (%0 -> %99 -> %100) */}
                <div className="relative w-32 h-32 mx-auto mb-4 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 124 124">
                        <circle
                            cx="62"
                            cy="62"
                            r={yaricap}
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth="9"
                        />
                        <circle
                            cx="62"
                            cy="62"
                            r={yaricap}
                            fill="none"
                            stroke={vurguRenk}
                            strokeWidth="9"
                            strokeLinecap="round"
                            strokeDasharray={cevre}
                            strokeDashoffset={dashOffset}
                            style={{ transition: 'stroke-dashoffset 60ms linear, stroke 250ms ease' }}
                        />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        {tamamMi ? (
                            <>
                                <span className="text-2xl leading-none mb-0.5">✅</span>
                                <span className="text-lg font-black text-emerald-400 tabular-nums">%100</span>
                            </>
                        ) : (
                            <>
                                <span className="text-3xl font-black text-white tabular-nums tracking-tight">
                                    %{gosterilenYuzde}
                                </span>
                                <span className="text-[9px] font-black text-slate-400 tracking-widest mt-0.5">
                                    YÜKLENİYOR
                                </span>
                            </>
                        )}
                    </div>
                </div>

                {/* BAŞLIK */}
                <h3
                    className={`text-sm sm:text-base font-black tracking-wider uppercase mb-2 ${
                        tamamMi ? 'text-emerald-400' : 'text-white'
                    }`}
                >
                    {durum.baslik}
                </h3>

                {/* MAÇ KARTI BANDI */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-2xl px-3.5 py-2.5 mb-3">
                    <div className="text-[11px] font-black text-slate-200 truncate">
                        {durum.evSahibi} <span className="text-slate-500 mx-1">vs</span> {durum.misafir}
                    </div>
                    <div className="text-xs font-black text-amber-400 mt-0.5 tracking-widest">
                        {durum.skorMetni}
                    </div>
                </div>

                {/* YATAY PROGRESS BAR */}
                <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800 mb-3">
                    <div
                        className={`h-full rounded-full transition-all duration-75 ${
                            tamamMi
                                ? 'bg-emerald-500'
                                : durum.kayitTuru === 'detayli'
                                ? 'bg-gradient-to-r from-blue-600 via-cyan-400 to-blue-500'
                                : 'bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-500'
                        }`}
                        style={{ width: `${gosterilenYuzde}%` }}
                    />
                </div>

                {/* GÖREV DURUM MESAJI */}
                <div className={`text-xs font-bold leading-relaxed rounded-xl p-3 ${tamamMi ? 'bg-emerald-950/60 border border-emerald-700/60 text-emerald-100 text-left' : 'text-slate-400 min-h-[36px]'}`}>
                    {canliDurumNotu}
                </div>

                {/* WHATSAPP REHBER KUTUSU + CANLI MESAJ BALONU ÖNİZLEMESİ + KOPYALA & TAMAM BUTONU */}
                {tamamMi && (
                    <div className="mt-3.5 space-y-2.5">
                        {durum.whatsappMetni && (
                            <div className="bg-slate-950/90 border border-slate-700 rounded-2xl p-3.5 text-left">
                                {durum.whatsappRehberNotu && (
                                    <p className="text-[11px] font-bold text-amber-200 leading-relaxed mb-2.5">
                                        {durum.whatsappRehberNotu}
                                    </p>
                                )}

                                {/* WHATSAPP GRUBU CANLI ÖNİZLEME ALANI */}
                                <div className="mb-3">
                                    <div className="flex items-center justify-between mb-1.5 px-0.5">
                                        <span className="text-[10px] font-black tracking-wider text-emerald-400 uppercase">
                                            💬 WHATSAPP GRUBU ÖNİZLEMESİ
                                        </span>
                                        {wpKopyalandi && (
                                            <span className="text-[10px] font-black text-emerald-300 bg-emerald-950 border border-emerald-600 px-2 py-0.5 rounded-full">
                                                ✓ Kopyalandı
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-slate-300 font-semibold mb-2 px-0.5">
                                        Bunu kopyalayıp gönderdiğinizde WhatsApp grubunda aynen bu şekilde çıkacaktır:
                                    </p>

                                    {/* Orijinal WhatsApp Sohbet Arka Planı ve Yeşil Gönderilen Mesaj Balonu */}
                                    <div className="bg-[#efeae2] rounded-xl p-2.5 border border-slate-600/80 shadow-inner">
                                        <div className="bg-[#d9fdd3] text-[#111b21] rounded-lg rounded-tr-none px-3 py-2 shadow-sm ml-auto max-w-[96%] border border-[#c3ebb9] relative">
                                            <div className="whitespace-pre-line text-[11.5px] leading-[1.45] font-sans font-medium select-text pr-1">
                                                {durum.whatsappMetni}
                                            </div>
                                            <div className="flex items-center justify-end gap-1 mt-1 -mb-0.5">
                                                <span className="text-[9.5px] text-[#667781] font-medium">
                                                    {new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                                <span className="text-[11px] font-black text-[#53bdeb] leading-none tracking-tighter">
                                                    ✓✓
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={whatsappMetniniKopyala}
                                    className={`w-full font-black text-xs py-3.5 px-4 rounded-xl tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 border ${
                                        wpKopyalandi
                                            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                            : 'bg-[#25D366] hover:bg-[#1ebe5d] active:scale-[0.99] text-slate-950 border-emerald-300'
                                    }`}
                                >
                                    <span>{wpKopyalandi ? '✅' : '📋'}</span>
                                    <span>
                                        {wpKopyalandi
                                            ? 'KOPYALANDI! WHATSAPP GRUBUNA YAPIŞTIRIN'
                                            : 'WHATSAPP İÇİN KOPYALA'}
                                    </span>
                                </button>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={onKapat}
                            className="w-full bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 font-black text-xs sm:text-sm py-3.5 rounded-xl tracking-widest shadow-lg"
                        >
                            ✓ TAMAM
                        </button>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

// ============================================================================
// 🪪 2027-2028 VİZE YENİLEME (EK-2) VE EVRAKLARIM MODÜLÜ
// SADECE: SERVET KAYA (35262701), SELÇUK SEZER (35262702), ÖNDER ASLAN (35262735)
// ============================================================================
const vizeEvrakYetkiliMi = (komiser: any, herkeseAcik: boolean = false): boolean => {
    if (!komiser) return false;
    if (herkeseAcik) return true;
    const temizSicil = String(komiser.komiser_id || '').replace(/\s+/g, '').toLowerCase();
    const temizAd = aramaNormalize(komiser.ad_soyad || '');
    if (
        temizSicil === '35262735' ||
        temizSicil === '35262702' ||
        temizSicil === '35262701' ||
        temizSicil === 'mankoman' ||
        temizSicil.startsWith('admin')
    ) {
        return true;
    }
    return (
        temizAd === 'ONDER ASLAN' ||
        temizAd === 'SELCUK SEZER' ||
        temizAd === 'SERVET KAYA'
    );
};

const ek2VizeFormuYazdir = (veri: {
    sezon: string;
    ad_soyad: string;
    tc_no: string;
    dogum_yeri_tarihi: string;
    baslama_tarihi: string;
    is_adresi: string;
    telefon_fax: string;
    cep_tlf: string;
    email: string;
    basvuru_tarihi: string;
    vesikalik_url: string;
}) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        alert("Lütfen tarayıcınızın 'Açılır Pencere' (Pop-up) engelleyicisini kapatın.");
        return;
    }

    const esc = (s: any) =>
        String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

    const sezonStr = veri.sezon || '2027-2028';
    const onayYili = sezonStr.split('-')[0] || '2027';

    const doc = printWindow.document;
    doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=794, initial-scale=1">
<title>EK2_Vize_Formu_${esc(veri.ad_soyad)}</title>
<style>
  @page { size: A4 portrait; margin: 0mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0;
    padding: 0;
    width: 210mm;
    height: 297mm;
    background: #ffffff;
    color: #000000;
    font-family: Calibri, Arial, Helvetica, sans-serif;
  }
  .a4-dis-sayfa {
    width: 210mm;
    height: 295mm;
    padding: 9mm 11mm;
    background: #ffffff;
    overflow: hidden;
  }
  /* SADECE A4 DIŞ ÇERÇEVESİ VAR — İÇTEKİ KALIN ÇERÇEVE TAMAMEN KALDIRILDI */
  .a4-dis-cerceve {
    width: 100%;
    height: 100%;
    border: 1.6px solid #000000;
    padding: 9mm 13mm 10mm 13mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background: #ffffff;
  }
  .ust-baslik {
    text-align: center;
    margin-bottom: 4mm;
  }
  .ust-baslik img {
    height: 60px;
    width: auto;
    display: block;
    margin: 0 auto 8px auto;
  }
  .ust-baslik h1 {
    margin: 0;
    font-family: "Times New Roman", Georgia, serif;
    font-size: 16px;
    font-weight: 800;
    letter-spacing: 0.03em;
  }
  .bilgi-ve-foto {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    margin-top: 2mm;
  }
  .bilgi-tablosu {
    flex: 1;
    border-collapse: collapse;
    font-size: 12.5px;
    font-weight: 700;
  }
  .bilgi-tablosu td {
    padding: 3.5px 2px;
    vertical-align: bottom;
    line-height: 1.3;
  }
  .bilgi-etiket {
    width: 175px;
    font-weight: 800;
  }
  .bilgi-iki-nokta {
    width: 12px;
    text-align: center;
    font-weight: 800;
  }
  .bilgi-deger {
    font-weight: 800;
    word-break: break-word;
  }
  .mail-satiri {
    color: #1d4ed8;
    text-decoration: underline;
    font-size: 12.5px;
    font-weight: 600;
    margin-top: 2px;
    display: inline-block;
  }
  .vesikalik-kutu {
    width: 35mm;
    height: 45mm;
    border: 1px solid #64748b;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
    background: #f8fafc;
  }
  .vesikalik-kutu img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .vesikalik-bos {
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
    text-align: center;
    padding: 6px;
  }
  .beyan-blok {
    margin-top: 4mm;
    font-size: 12.2px;
    font-weight: 800;
    line-height: 1.55;
  }
  .beyan-paragraf {
    text-indent: 24px;
    margin: 0 0 10px 0;
  }
  .komiser-imza-satiri {
    display: flex;
    justify-content: flex-end;
    padding-right: 18mm;
    margin-top: 3mm;
  }
  .komiser-imza-kutu {
    text-align: center;
    min-width: 190px;
    font-size: 12px;
    font-weight: 800;
    line-height: 1.35;
  }
  .islak-imza-bosluk {
    height: 18mm;
  }
  .uygundur-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    text-align: center;
    font-size: 12px;
    font-weight: 800;
    margin-top: 2mm;
  }
  .uygundur-imza-bosluk {
    height: 17mm;
  }
  .alt-onay-blok {
    margin-top: 4mm;
    font-size: 12.2px;
    font-weight: 800;
    line-height: 1.55;
  }
  .noktali-kimlik {
    text-indent: 24px;
    margin: 0;
  }
  .bolge-muduru-kutu {
    text-align: center;
    margin-top: 3mm;
    font-size: 12.2px;
    font-weight: 800;
    line-height: 1.45;
  }
  .bolge-imza-bosluk {
    height: 16mm;
  }
</style>
</head>
<body>
  <div class="a4-dis-sayfa">
    <div class="a4-dis-cerceve">
      <div>
        <div class="ust-baslik">
          <img src="${esc(AMATOR_MERKEZ_LOGO)}" crossorigin="anonymous" alt="TFF Logo" />
          <h1>FUTBOL SAHA KOMİSERİ VİZE FORMU &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(EK-2)</h1>
        </div>

        <div class="bilgi-ve-foto">
          <div>
            <table class="bilgi-tablosu">
              <tr>
                <td class="bilgi-etiket">ADI SOYADI</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.ad_soyad)}</td>
              </tr>
              <tr>
                <td class="bilgi-etiket">TC NO</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.tc_no)}</td>
              </tr>
              <tr>
                <td class="bilgi-etiket">DOĞUM YERİ ve TARİHİ</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.dogum_yeri_tarihi)}</td>
              </tr>
              <tr>
                <td class="bilgi-etiket">SAHA KOMİSERİ GÖREVİNE<br/>BAŞLAMA TARİHİ</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.baslama_tarihi)}</td>
              </tr>
              <tr>
                <td class="bilgi-etiket">İŞ ADRESİ</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.is_adresi)}</td>
              </tr>
              <tr><td colspan="3" style="height:8px;"></td></tr>
              <tr>
                <td class="bilgi-etiket">TELEFON ve FAX</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.telefon_fax)}</td>
              </tr>
              <tr>
                <td class="bilgi-etiket">CEP TLF. Ve MAİL</td>
                <td class="bilgi-iki-nokta">:</td>
                <td class="bilgi-deger">${esc(veri.cep_tlf)}</td>
              </tr>
            </table>
            ${veri.email ? `<span class="mail-satiri">${esc(veri.email)}</span>` : ''}
          </div>

          <div class="vesikalik-kutu">
            ${veri.vesikalik_url
                ? `<img src="${esc(veri.vesikalik_url)}" crossorigin="anonymous" alt="Vesikalık" />`
                : `<div class="vesikalik-bos">VESİKALIK<br/>FOTOĞRAF</div>`}
          </div>
        </div>

        <div class="beyan-blok">
          <p class="beyan-paragraf">
            FUTBOL MÜSABAKALARINDA SAHA KOMİSERLERİ GÖREVİ YAPMAMIN SAĞLIK<br/>
            YÖNÜNDEN ELVERİŞLİ OLDUĞUNU BEYAN EDERİM.
          </p>
          <p class="beyan-paragraf" style="margin-bottom:0;">
            ${esc(sezonStr)} FUTBOL SEZONUNDA BU GÖREVİME DEVAM ETMEK İSTİYORUM.<br/>
            <span style="display:inline-block;text-indent:0;">ONAYINIZA ARZ EDERİM. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${esc(veri.basvuru_tarihi)}</span>
          </p>
        </div>
      </div>

      <div class="komiser-imza-satiri">
        <div class="komiser-imza-kutu">
          <div>SAHA KOMİSERİNİN</div>
          <div>ADI SOYADI-İMZASI</div>
          <div style="margin-top:2px;">${esc(veri.ad_soyad)}</div>
          <div class="islak-imza-bosluk"></div>
        </div>
      </div>

      <div class="uygundur-grid">
        <div>
          <div>UYGUNDUR</div>
          <div class="uygundur-imza-bosluk"></div>
          <div>TÜRKİYE FUTBOL SAHA KOMİSERLERİ<br/>DERNEĞİ ŞUBE BAŞKANI</div>
        </div>
        <div>
          <div>UYGUNDUR</div>
          <div class="uygundur-imza-bosluk"></div>
          <div>FUTBOL İL TEMSİLCİSİ</div>
        </div>
      </div>

      <div class="alt-onay-blok">
        <p class="noktali-kimlik">
          YUKARIDA KİMLİĞİ YAZILI .........................................................................................
        </p>
        <div style="margin-top:2px;">
          ${esc(sezonStr)} FUTBOL SEZONUNDA FUTBOL SAHA KOMİSERLİĞİ GÖREVİNE DEVAM<br/>
          ETMESİNE ONAY VERİLMİŞTİR.
        </div>
        <div class="bolge-muduru-kutu">
          <div style="letter-spacing:0.25em;">O N A Y</div>
          <div class="bolge-imza-bosluk"></div>
          <div>TFF BÖLGE MÜDÜRÜ</div>
          <div>......./....../${esc(onayYili)}</div>
        </div>
      </div>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
        window.close();
      }, 600);
    };
  </script>
</body>
</html>`);
    doc.close();
};

const EvraklarimVizeStudyosu = ({
    seciliKomiser,
    aktifSehir,
    varsayilanTc,
    renderOrtakHeader
}: {
    seciliKomiser: any;
    aktifSehir: string;
    varsayilanTc: string;
    renderOrtakHeader: (geriDon?: boolean) => React.ReactNode;
}) => {
    const [yukleniyor, setYukleniyor] = useState(true);
    const [kaydediliyor, setKaydediliyor] = useState(false);
    const [onizlemeAcik, setOnizlemeAcik] = useState(false);
    const [yuklenenAlan, setYuklenenAlan] = useState<string | null>(null);

    const [sezon, setSezon] = useState('2027-2028');
    const [adSoyad, setAdSoyad] = useState('');
    const [tcNo, setTcNo] = useState('');
    const [dogumYeriTarihi, setDogumYeriTarihi] = useState('');
    const [baslamaTarihi, setBaslamaTarihi] = useState('');
    const [isAdresi, setIsAdresi] = useState('');
    const [telefonFax, setTelefonFax] = useState('');
    const [cepTlf, setCepTlf] = useState('');
    const [email, setEmail] = useState('');
    const [basvuruTarihi, setBasvuruTarihi] = useState('01.06.2027');

    const [vesikalikUrl, setVesikalikUrl] = useState('');
    const [adliSicilUrl, setAdliSicilUrl] = useState('');
    const [saglikRaporuUrl, setSaglikRaporuUrl] = useState('');
    const [sonGuncelleme, setSonGuncelleme] = useState<string | null>(null);

    useEffect(() => {
        if (!seciliKomiser?.komiser_id) return;
        let aktif = true;
        const veriyiCek = async () => {
            setYukleniyor(true);
            try {
                const { data, error } = await supabase
                    .from('komiser_vize_evraklari')
                    .select('*')
                    .eq('komiser_id', String(seciliKomiser.komiser_id))
                    .maybeSingle();

                if (!aktif) return;

                if (data && !error) {
                    const fv = data.form_verileri || {};
                    setSezon(data.sezon || '2027-2028');
                    setAdSoyad(fv.ad_soyad || seciliKomiser.ad_soyad || '');
                    setTcNo(fv.tc_no || varsayilanTc || '');
                    setDogumYeriTarihi(fv.dogum_yeri_tarihi || '');
                    setBaslamaTarihi(fv.baslama_tarihi || '');
                    setIsAdresi(fv.is_adresi || '');
                    setTelefonFax(fv.telefon_fax || '');
                    setCepTlf(fv.cep_tlf || seciliKomiser.telefon || '');
                    setEmail(fv.email || '');
                    setBasvuruTarihi(fv.basvuru_tarihi || '01.06.2027');
                    setVesikalikUrl(data.vesikalik_url || '');
                    setAdliSicilUrl(data.adli_sicil_url || '');
                    setSaglikRaporuUrl(data.saglik_raporu_url || '');
                    setSonGuncelleme(data.updated_at || null);
                } else {
                    setAdSoyad(seciliKomiser.ad_soyad || '');
                    setTcNo(varsayilanTc || '');
                    setCepTlf(seciliKomiser.telefon || '');
                }
            } catch (e) {
                console.error(e);
            } finally {
                if (aktif) setYukleniyor(false);
            }
        };
        veriyiCek();
        return () => { aktif = false; };
    }, [seciliKomiser, varsayilanTc]);

    const dosyaYukle = async (
        alan: 'vesikalik' | 'adli_sicil' | 'saglik_raporu',
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = e.target.files?.[0];
        if (!file || !seciliKomiser?.komiser_id) return;

        if (alan === 'vesikalik' && !file.type.startsWith('image/')) {
            alert('⚠️ Vesikalık fotoğraf alanına lütfen fotoğraf (JPG / PNG) yükleyiniz.');
            e.target.value = '';
            return;
        }

        if (file.size > 12 * 1024 * 1024) {
            alert('⚠️ Dosya boyutu en fazla 12 MB olabilir.');
            e.target.value = '';
            return;
        }

        setYuklenenAlan(alan);
        try {
            let yuklenecekDosya: File = file;
            let uzanti = (file.name.split('.').pop() || 'webp').toLowerCase();

            if (file.type.startsWith('image/')) {
                const sikistirmaAyar =
                    alan === 'vesikalik'
                        ? { maxSizeMB: 0.3, maxWidthOrHeight: 900, useWebWorker: true, fileType: 'image/webp', initialQuality: 0.88 }
                        : { maxSizeMB: 0.6, maxWidthOrHeight: 1800, useWebWorker: true, fileType: 'image/webp', initialQuality: 0.85 };
                yuklenecekDosya = await imageCompression(file, sikistirmaAyar);
                uzanti = 'webp';
            }

            const temizSicil = String(seciliKomiser.komiser_id).replace(/\s+/g, '');
            const dosyaYolu = `vize_evraklari/${temizSicil}_${alan}_${Date.now()}.${uzanti}`;

            const { data, error } = await supabase.storage
                .from('rapor_resimleri')
                .upload(dosyaYolu, yuklenecekDosya, {
                    cacheControl: '31536000',
                    upsert: true,
                    contentType: file.type === 'application/pdf' ? 'application/pdf' : 'image/webp'
                });

            if (error || !data) {
                throw new Error(error?.message || 'Dosya yüklenemedi');
            }

            const { data: pubData } = supabase.storage.from('rapor_resimleri').getPublicUrl(dosyaYolu);
            const url = pubData.publicUrl;

            if (alan === 'vesikalik') setVesikalikUrl(url);
            if (alan === 'adli_sicil') setAdliSicilUrl(url);
            if (alan === 'saglik_raporu') setSaglikRaporuUrl(url);
        } catch (err: any) {
            alert('❌ Yükleme sırasında bir sorun oluştu: ' + (err?.message || 'Bilinmeyen hata'));
        } finally {
            setYuklenenAlan(null);
            e.target.value = '';
        }
    };

    const tumVizeDosyasiniKaydet = async () => {
        if (!seciliKomiser?.komiser_id) return;
        if (!adSoyad.trim() || !tcNo.trim()) {
            alert('⚠️ Lütfen en az Adı Soyadı ve T.C. Kimlik Numarası alanlarını doldurunuz.');
            return;
        }

        setKaydediliyor(true);
        try {
            const kayitSehri = seciliKomiser?.sehir || (aktifSehir === 'genelmerkez' ? 'izmir' : aktifSehir) || 'izmir';
            const simdi = new Date().toISOString();
            const formVerileri = {
                ad_soyad: adSoyad.trim(),
                tc_no: tcNo.trim(),
                dogum_yeri_tarihi: dogumYeriTarihi.trim(),
                baslama_tarihi: baslamaTarihi.trim(),
                is_adresi: isAdresi.trim(),
                telefon_fax: telefonFax.trim(),
                cep_tlf: cepTlf.trim(),
                email: email.trim().toLowerCase(),
                basvuru_tarihi: basvuruTarihi.trim() || '01.06.2027'
            };

            const payload = {
                komiser_id: String(seciliKomiser.komiser_id),
                ad_soyad: turkceBuyukHarf(adSoyad.trim() || seciliKomiser.ad_soyad),
                sehir: kayitSehri,
                sezon,
                form_verileri: formVerileri,
                vesikalik_url: vesikalikUrl || null,
                adli_sicil_url: adliSicilUrl || null,
                saglik_raporu_url: saglikRaporuUrl || null,
                updated_at: simdi
            };

            const { error } = await supabase
                .from('komiser_vize_evraklari')
                .upsert(payload, { onConflict: 'komiser_id' });

            if (error) {
                alert('❌ Kayıt hatası (Supabase SQL tablosunun açıldığından emin olun): ' + error.message);
            } else {
                setSonGuncelleme(simdi);
                alert('✅ Vize yenileme formunuz ve yüklediğiniz evraklar Yönetim Merkezine başarıyla kaydedildi!');
            }
        } catch (err: any) {
            alert('Bağlantı hatası: ' + err?.message);
        } finally {
            setKaydediliyor(false);
        }
    };

    const aktifFormPaketi = {
        sezon,
        ad_soyad: adSoyad.trim() || seciliKomiser?.ad_soyad || '',
        tc_no: tcNo.trim(),
        dogum_yeri_tarihi: dogumYeriTarihi.trim(),
        baslama_tarihi: baslamaTarihi.trim(),
        is_adresi: isAdresi.trim(),
        telefon_fax: telefonFax.trim(),
        cep_tlf: cepTlf.trim(),
        email: email.trim().toLowerCase(),
        basvuru_tarihi: basvuruTarihi.trim() || '01.06.2027',
        vesikalik_url: vesikalikUrl
    };

    const onayYili = (sezon || '2027-2028').split('-')[0] || '2027';

    return (
        <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
            {renderOrtakHeader(true)}
            <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6 overflow-y-auto space-y-6">
                {/* ÜST BAŞLIK KARTI */}
                <div className="bg-slate-900 text-white rounded-2xl p-5 md:p-6 border-l-4 border-cyan-400 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 bg-cyan-950 text-cyan-300 border border-cyan-700/60 px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase mb-2">
                            <span>🪪</span> YENİ SEZON VİZE VE ÖZLÜK DOSYASI
                        </div>
                        <h2 className="text-xl md:text-2xl font-black tracking-wide">
                            EVRAKLARIM ({sezon} SEZONU)
                        </h2>
                        <p className="text-xs text-slate-300 font-medium mt-1">
                            EK-2 Futbol Saha Komiseri Vize Formu bilgileriniz ile Adli Sicil ve Sağlık Raporu belgelerinizi buradan yükleyip A4 çıktısı alabilirsiniz.
                        </p>
                        {sonGuncelleme && (
                            <p className="text-[11px] text-emerald-400 font-bold mt-2">
                                ✓ Son Kayıt: {new Date(sonGuncelleme).toLocaleString('tr-TR')}
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setOnizlemeAcik(true)}
                        className="bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs px-4 py-3.5 rounded-xl shadow-md tracking-wider shrink-0 flex items-center justify-center gap-2"
                    >
                        <span>📄</span> EK-2 A4 ÖNİZLE &amp; YAZDIR
                    </button>
                </div>

                {yukleniyor ? (
                    <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 shadow-sm">
                        <div className="w-10 h-10 border-4 border-slate-300 border-t-cyan-600 rounded-full animate-spin mx-auto mb-3"></div>
                        <p className="text-xs font-black text-slate-500 tracking-widest">EVRAK DOSYANIZ YÜKLENİYOR...</p>
                    </div>
                ) : (
                    <>
                        {/* 1. BÖLÜM: EK-2 VİZE FORMU VE VESİKALIK FOTOĞRAF */}
                        <div className="bg-white rounded-2xl p-5 md:p-7 border border-slate-200 shadow-sm space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                                <div>
                                    <h3 className="text-base md:text-lg font-black text-slate-800 tracking-wide">
                                        1. FUTBOL SAHA KOMİSERİ VİZE FORMU (EK-2)
                                    </h3>
                                    <p className="text-xs text-slate-500 font-bold mt-0.5">
                                        İmza alanı ıslak imza için boş bırakılır; girdiğiniz bilgiler tek sayfa resmi A4 şablonuna işlenir.
                                    </p>
                                </div>
                                <select
                                    value={sezon}
                                    onChange={(e) => {
                                        const yeniSezon = e.target.value;
                                        setSezon(yeniSezon);
                                        if (yeniSezon === '2027-2028' && basvuruTarihi.endsWith('2026')) {
                                            setBasvuruTarihi('01.06.2027');
                                        }
                                    }}
                                    className="bg-slate-900 text-amber-300 font-black text-xs px-3.5 py-2.5 rounded-xl border border-slate-700 cursor-pointer outline-none"
                                >
                                    <option value="2027-2028">2027-2028 SEZONU</option>
                                    <option value="2028-2029">2028-2029 SEZONU</option>
                                    <option value="2026-2027">2026-2027 SEZONU</option>
                                </select>
                            </div>

                            {/* VESİKALIK + TEMEL KİMLİK ALANLARI */}
                            <div className="flex flex-col md:flex-row gap-6 items-center md:items-start">
                                {/* VESİKALIK KUTUSU */}
                                <div className="w-40 shrink-0 flex flex-col items-center">
                                    <div className="w-36 h-44 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center shadow-inner relative">
                                        {vesikalikUrl ? (
                                            <img src={vesikalikUrl} alt="Vesikalık" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="text-center p-3">
                                                <span className="text-3xl block mb-1">📷</span>
                                                <span className="text-[10px] font-black text-slate-400 leading-tight block">
                                                    VESİKALIK FOTOĞRAF
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <label className="mt-2.5 w-full bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-black py-2.5 px-3 rounded-xl text-center cursor-pointer shadow transition-colors">
                                        {yuklenenAlan === 'vesikalik'
                                            ? '⚙️ YÜKLENİYOR...'
                                            : vesikalikUrl
                                            ? '🔄 FOTOĞRAFI DEĞİŞTİR'
                                            : '📸 FOTOĞRAF YÜKLE'}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            disabled={yuklenenAlan !== null}
                                            onChange={(e) => dosyaYukle('vesikalik', e)}
                                        />
                                    </label>
                                </div>

                                {/* SOL & SAĞ FORM KUTULARI */}
                                <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">Adı Soyadı *</label>
                                        <input
                                            type="text"
                                            value={adSoyad}
                                            onChange={(e) => setAdSoyad(e.target.value)}
                                            placeholder="Örn: Önder ASLAN"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">T.C. Kimlik No *</label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={11}
                                            value={tcNo}
                                            onChange={(e) => setTcNo(e.target.value.replace(/[^0-9]/g, '').slice(0, 11))}
                                            placeholder="11 haneli T.C. Kimlik No"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">Doğum Yeri ve Tarihi</label>
                                        <input
                                            type="text"
                                            value={dogumYeriTarihi}
                                            onChange={(e) => setDogumYeriTarihi(e.target.value)}
                                            placeholder="Örn: İzmir 28.10.1974"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">Göreve Başlama Tarihi</label>
                                        <input
                                            type="text"
                                            value={baslamaTarihi}
                                            onChange={(e) => setBaslamaTarihi(e.target.value)}
                                            placeholder="Örn: 28.10.2021"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">İş Adresi / Kurumu</label>
                                        <input
                                            type="text"
                                            value={isAdresi}
                                            onChange={(e) => setIsAdresi(turkceBuyukHarf(e.target.value))}
                                            placeholder="Örn: GENÇLİK VE SPOR BAK. İZMİR İL MÜD."
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">İş Telefon ve Fax</label>
                                        <input
                                            type="text"
                                            value={telefonFax}
                                            onChange={(e) => setTelefonFax(e.target.value)}
                                            placeholder="Örn: 0 (232) 683 35 00"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">Cep Telefonu</label>
                                        <input
                                            type="tel"
                                            value={cepTlf}
                                            onChange={(e) => setCepTlf(e.target.value)}
                                            placeholder="Örn: 5412772445"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">E-Posta (Mail) Adresi</label>
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="ornek@hotmail.com"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">Form Başvuru Tarihi</label>
                                        <input
                                            type="text"
                                            value={basvuruTarihi}
                                            onChange={(e) => setBasvuruTarihi(e.target.value)}
                                            placeholder="Örn: 01.06.2027"
                                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-cyan-600 focus:bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 2. BÖLÜM: EK EVRAKLAR (ADLİ SİCİL KAYDI VE SAĞLIK RAPORU) */}
                        <div className="bg-white rounded-2xl p-5 md:p-7 border border-slate-200 shadow-sm space-y-4">
                            <div className="border-b border-slate-200 pb-3">
                                <h3 className="text-base md:text-lg font-black text-slate-800 tracking-wide">
                                    2. ZORUNLU VİZE EK BELGELERİ (PDF VEYA FOTOĞRAF)
                                </h3>
                                <p className="text-xs text-slate-500 font-bold mt-0.5">
                                    e-Devlet barkodlu Adli Sicil Kaydınızı ve Sağlık Raporunuzu PDF veya görsel olarak yükleyebilirsiniz.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* ADLİ SİCİL KAYDI */}
                                <div className={`rounded-2xl p-4 border-2 transition-all ${adliSicilUrl ? 'bg-emerald-50/50 border-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div>
                                            <span className="text-xs font-black text-slate-800 uppercase block">📄 ADLİ SİCİL KAYDI</span>
                                            <span className="text-[11px] font-bold text-slate-500">e-Devlet PDF veya Fotoğraf</span>
                                        </div>
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${adliSicilUrl ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                            {adliSicilUrl ? '✓ YÜKLENDİ' : 'BEKLİYOR'}
                                        </span>
                                    </div>
                                    <div className="flex gap-2">
                                        <label className="flex-1 bg-slate-800 hover:bg-slate-900 text-white text-xs font-black py-3 px-3 rounded-xl text-center cursor-pointer shadow">
                                            {yuklenenAlan === 'adli_sicil'
                                                ? '⚙️ YÜKLENİYOR...'
                                                : adliSicilUrl
                                                ? '🔄 BELGEYİ DEĞİŞTİR'
                                                : '📤 BELGE YÜKLE'}
                                            <input
                                                type="file"
                                                accept="application/pdf,image/*"
                                                className="hidden"
                                                disabled={yuklenenAlan !== null}
                                                onChange={(e) => dosyaYukle('adli_sicil', e)}
                                            />
                                        </label>
                                        {adliSicilUrl && (
                                            <a
                                                href={adliSicilUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black py-3 px-4 rounded-xl shadow flex items-center justify-center"
                                            >
                                                👁️ GÖR
                                            </a>
                                        )}
                                    </div>
                                </div>

                                {/* SAĞLIK RAPORU */}
                                <div className={`rounded-2xl p-4 border-2 transition-all ${saglikRaporuUrl ? 'bg-emerald-50/50 border-emerald-400' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div>
                                            <span className="text-xs font-black text-slate-800 uppercase block">🏥 SAĞLIK RAPORU</span>
                                            <span className="text-[11px] font-bold text-slate-500">Hekim Onaylı PDF veya Fotoğraf</span>
                                        </div>
                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${saglikRaporuUrl ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                            {saglikRaporuUrl ? '✓ YÜKLENDİ' : 'BEKLİYOR'}
                                        </span>
                                    </div>
                                    <div className="flex gap-2">
                                        <label className="flex-1 bg-slate-800 hover:bg-slate-900 text-white text-xs font-black py-3 px-3 rounded-xl text-center cursor-pointer shadow">
                                            {yuklenenAlan === 'saglik_raporu'
                                                ? '⚙️ YÜKLENİYOR...'
                                                : saglikRaporuUrl
                                                ? '🔄 BELGEYİ DEĞİŞTİR'
                                                : '📤 BELGE YÜKLE'}
                                            <input
                                                type="file"
                                                accept="application/pdf,image/*"
                                                className="hidden"
                                                disabled={yuklenenAlan !== null}
                                                onChange={(e) => dosyaYukle('saglik_raporu', e)}
                                            />
                                        </label>
                                        {saglikRaporuUrl && (
                                            <a
                                                href={saglikRaporuUrl}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black py-3 px-4 rounded-xl shadow flex items-center justify-center"
                                            >
                                                👁️ GÖR
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* ALT KAYDET VE YAZDIR BUTONLARI */}
                        <div className="flex flex-col sm:flex-row gap-3 pb-6">
                            <button
                                type="button"
                                onClick={() => setOnizlemeAcik(true)}
                                className="sm:w-2/5 bg-slate-800 hover:bg-slate-900 text-white font-black py-4 px-5 rounded-2xl shadow-md text-xs md:text-sm tracking-widest flex items-center justify-center gap-2"
                            >
                                <span>🖨️</span> EK-2 A4 ÖNİZLE / PDF İNDİR
                            </button>
                            <button
                                type="button"
                                onClick={tumVizeDosyasiniKaydet}
                                disabled={kaydediliyor}
                                className="sm:w-3/5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black py-4 px-6 rounded-2xl shadow-lg text-xs md:text-sm tracking-widest flex items-center justify-center gap-2"
                            >
                                {kaydediliyor ? '⚙️ SİSTEME KAYDEDİLİYOR...' : '💾 VİZE FORMUNU VE EVRAKLARIMI KAYDET'}
                            </button>
                        </div>
                    </>
                )}
            </div>

            {/* TAM EKRAN EK-2 A4 ÖNİZLEME MODALI (İÇ KALIN ÇERÇEVESİZ, TEK A4 DIŞ ÇERÇEVELİ) */}
            {onizlemeAcik && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[99995] bg-black/90 flex flex-col backdrop-blur-sm">
                    <div className="bg-slate-900 px-4 py-3.5 border-b border-slate-700 flex items-center justify-between gap-3 shrink-0">
                        <h3 className="text-white font-black text-xs md:text-base tracking-widest uppercase truncate">
                            📄 EK-2 VİZE FORMU ÖNİZLEME ({sezon})
                        </h3>
                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => ek2VizeFormuYazdir(aktifFormPaketi)}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs px-4 py-2 rounded-xl shadow flex items-center gap-1.5"
                            >
                                🖨️ A4 PDF İNDİR / YAZDIR
                            </button>
                            <button
                                type="button"
                                onClick={() => setOnizlemeAcik(false)}
                                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs px-3.5 py-2 rounded-xl border border-slate-600"
                            >
                                ✕ KAPAT
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto bg-slate-300 p-3 md:p-8 flex justify-center items-start">
                        <div className="bg-white w-[760px] min-w-[700px] min-h-[1050px] p-8 shadow-2xl border-2 border-black flex flex-col justify-between text-black font-sans mobile-zoom">
                            <style dangerouslySetInnerHTML={{ __html: `@media (max-width: 768px) { .mobile-zoom { zoom: 0.46; } }` }} />
                            <div>
                                <div className="text-center mb-6">
                                    <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF" className="h-16 w-auto mx-auto mb-2" />
                                    <h1 className="font-serif font-extrabold text-base tracking-wide">
                                        FUTBOL SAHA KOMİSERİ VİZE FORMU &nbsp;&nbsp;&nbsp;&nbsp;(EK-2)
                                    </h1>
                                </div>

                                <div className="flex justify-between items-start gap-6">
                                    <div className="flex-1 text-[13px] font-bold space-y-1.5">
                                        <div className="flex"><span className="w-44 shrink-0 font-extrabold">ADI SOYADI</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.ad_soyad || '-'}</span></div>
                                        <div className="flex"><span className="w-44 shrink-0 font-extrabold">TC NO</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.tc_no || '-'}</span></div>
                                        <div className="flex"><span className="w-44 shrink-0 font-extrabold">DOĞUM YERİ ve TARİHİ</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.dogum_yeri_tarihi || '-'}</span></div>
                                        <div className="flex items-end"><span className="w-44 shrink-0 font-extrabold leading-tight">SAHA KOMİSERİ GÖREVİNE<br />BAŞLAMA TARİHİ</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.baslama_tarihi || '-'}</span></div>
                                        <div className="flex"><span className="w-44 shrink-0 font-extrabold">İŞ ADRESİ</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.is_adresi || '-'}</span></div>
                                        <div className="pt-2 flex"><span className="w-44 shrink-0 font-extrabold">TELEFON ve FAX</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.telefon_fax || '-'}</span></div>
                                        <div className="flex"><span className="w-44 shrink-0 font-extrabold">CEP TLF. Ve MAİL</span><span className="w-4">:</span><span className="font-extrabold">{aktifFormPaketi.cep_tlf || '-'}</span></div>
                                        {aktifFormPaketi.email && (
                                            <div className="text-blue-700 underline font-semibold">{aktifFormPaketi.email}</div>
                                        )}
                                    </div>

                                    <div className="w-[132px] h-[170px] border border-slate-500 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                        {aktifFormPaketi.vesikalik_url ? (
                                            <img src={aktifFormPaketi.vesikalik_url} alt="Vesikalık" className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-[10px] font-bold text-slate-400 text-center px-2">VESİKALIK FOTOĞRAF</span>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-7 text-[12.5px] font-extrabold leading-relaxed space-y-4">
                                    <p className="indent-6">
                                        FUTBOL MÜSABAKALARINDA SAHA KOMİSERLERİ GÖREVİ YAPMAMIN SAĞLIK<br />
                                        YÖNÜNDEN ELVERİŞLİ OLDUĞUNU BEYAN EDERİM.
                                    </p>
                                    <p className="indent-6">
                                        {sezon} FUTBOL SEZONUNDA BU GÖREVİME DEVAM ETMEK İSTİYORUM.<br />
                                        <span className="inline-block indent-0">ONAYINIZA ARZ EDERİM. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{aktifFormPaketi.basvuru_tarihi}</span>
                                    </p>
                                </div>
                            </div>

                            {/* ISLAK İMZA İÇİN BOŞ KOMİSER İMZA ALANI */}
                            <div className="flex justify-end pr-14 my-4">
                                <div className="text-center text-xs font-extrabold">
                                    <div>SAHA KOMİSERİNİN</div>
                                    <div>ADI SOYADI-İMZASI</div>
                                    <div className="mt-0.5">{aktifFormPaketi.ad_soyad}</div>
                                    <div className="h-16"></div>
                                </div>
                            </div>

                            {/* UYGUNDUR BLOKLARI */}
                            <div className="grid grid-cols-2 gap-8 text-center text-xs font-extrabold my-2">
                                <div>
                                    <div>UYGUNDUR</div>
                                    <div className="h-16"></div>
                                    <div>TÜRKİYE FUTBOL SAHA KOMİSERLERİ<br />DERNEĞİ ŞUBE BAŞKANI</div>
                                </div>
                                <div>
                                    <div>UYGUNDUR</div>
                                    <div className="h-16"></div>
                                    <div>FUTBOL İL TEMSİLCİSİ</div>
                                </div>
                            </div>

                            {/* TFF BÖLGE MÜDÜRÜ ONAY BLOĞU */}
                            <div className="text-[12.5px] font-extrabold leading-relaxed mt-4">
                                <p className="indent-6">
                                    YUKARIDA KİMLİĞİ YAZILI .........................................................................................
                                </p>
                                <div>
                                    {sezon} FUTBOL SEZONUNDA FUTBOL SAHA KOMİSERLİĞİ GÖREVİNE DEVAM<br />
                                    ETMESİNE ONAY VERİLMİŞTİR.
                                </div>
                                <div className="text-center mt-3">
                                    <div className="tracking-[0.25em]">O N A Y</div>
                                    <div className="h-14"></div>
                                    <div>TFF BÖLGE MÜDÜRÜ</div>
                                    <div>......./....../{onayYili}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </main>
    );
};

export default function Home() {
    // --- 🔥 TUSOM AKILLI ŞEHİR RADARI (HİBRİT BEYİN) 🔥 ---
  const [aktifSehir, setAktifSehir] = useState('');
  const [vizeHerkeseAcik, setVizeHerkeseAcik] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const vizeDurumunuKontrolEt = async () => {
      try {
        const { data } = await supabase
          .from('komiser_vize_evraklari')
          .select('form_verileri')
          .eq('komiser_id', '__VIZE_SISTEM_AYARI__')
          .maybeSingle();
        if (isMounted && data?.form_verileri) {
          setVizeHerkeseAcik(Boolean(data.form_verileri.tum_komiserlere_acik));
        }
      } catch (e) {}
    };
    vizeDurumunuKontrolEt();
    return () => { isMounted = false; };
  }, [aktifSehir]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const domain = window.location.hostname;
      const kayitliSehir = localStorage.getItem('aktifSehir');

      if (kayitliSehir) {
          // Adam daha önce giriş yapmış ve şubesi zimmetlenmiş, onu kullan
          setAktifSehir(kayitliSehir);
      } else {
          // Adam ilk defa giriyor, adrese bak!
          if (domain.includes('izmir') || domain.includes('tfskdizmirsube')) {
              setAktifSehir('izmir'); // URL İzmir ise direkt İzmir yap, menü sorma
          } else if (domain.includes('kocaeli')) {
              setAktifSehir('kocaeli'); // URL Kocaeli ise direkt Kocaeli yap
          } else {
              setAktifSehir('genelmerkez'); // URL Genel Merkez ise (Uygulama) menü seçtir
          }
      }
    }
  }, []);
  // ---------------------------------
    const hizliSifreTalebi = async () => {
      const sicil = window.prompt("Şifre sıfırlama talebi için lütfen SİCİL NUMARANIZI giriniz:");
      if (!sicil) return;

      let girilenSicil = sicil.trim();

      // Plaka otomatik algılama (Basit bir zeka ekliyoruz, ilerde geliştirilebilir)
      // 35 ile başlıyorsa İzmir, 41 ile başlıyorsa Kocaeli vs. 
      // Ancak doğrudan veritabanından sorgulamak en güvenlisi.
      if (/^\d{4,10}$/.test(girilenSicil) && girilenSicil.length < 8 && !girilenSicil.startsWith('35') && !girilenSicil.startsWith('41')) {
          // Eğer çok kısa bir sicil girdiyse ve başında plaka yoksa, şimdilik İzmir kabul edelim (Gerçekte her komiser tam sicilini bilmeli)
          girilenSicil = '35' + girilenSicil; 
      }

      const onay = window.confirm(`🚨 DİKKAT!\n\n${girilenSicil} sicil numarası için Şube Yönetiminize 'Şifre Sıfırlama Talebi' göndermek istediğinize emin misiniz?`);
      
      if (!onay) return;

      try {
          // 🔥 YENİ ZEKÂ: Adamın sicilini Supabase'de ara, İLİNİ BUL! 🔥
          // Artık .eq('sehir', aktifSehir) yok, çünkü aktifSehir henüz belli değil.
          const { data, error } = await supabase.from('komiserler').select('ad_soyad, sehir').eq('komiser_id', girilenSicil).single();
          
          if (error || !data) {
              alert("❌ HATA: Bu sicil numarasına ait bir kayıt bulunamadı!");
              return;
          }

          const komiserinSehri = data.sehir; // İşte komiserin asıl ili!

          // 🔥 ŞEHİR MÜHRÜ İLE VERİTABANINA YAZ 🔥
          const { error: insertError } = await supabase.from('sifre_talepleri').insert([{
              komiser_id: girilenSicil,
              ad_soyad: data.ad_soyad,
              durum: 'bekliyor',
              sehir: komiserinSehri 
          }]);

          if (!insertError) {
              alert(`✅ BAŞARILI: Şifre sıfırlama talebiniz ${turkceBuyukHarf(komiserinSehri)} Şube Yönetimine iletildi!\n\nLütfen yöneticinizle iletişime geçerek yeni şifrenizi belirleyiniz.`);
          } else {
              alert("❌ HATA: Talebiniz iletilemedi: " + insertError.message);
          }
      } catch (err) {
          alert("❌ BAĞLANTI HATASI: Lütfen internetinizi kontrol edip tekrar deneyin.");
      }
  };
    const fotografYukle = async (secilenDosya: File) => {
    try {
      const ayarlar = {
        maxSizeMB: 0.25,             
        maxWidthOrHeight: 1600,      
        useWebWorker: true,
        fileType: 'image/webp',      
        initialQuality: 0.8          
      };
      const sikistirilmisDosya = await imageCompression(secilenDosya, ayarlar);
      const benzersizIsim = `${Date.now()}-${sikistirilmisDosya.name.replace(/[^a-zA-Z0-9.]/g, '')}`; 
      
      const { data, error } = await supabase.storage
        .from('raporlar')
        .upload(`fotograflar/${benzersizIsim}`, sikistirilmisDosya);

      if (error) throw error;
      return data.path; 

    } catch (hata) {
      alert("Fotoğraf yüklenirken bir hata oluştu!");
      return null;
    }
  };

const [kucukHeader, setKucukHeader] = useState(false);

  useEffect(() => {
      const handleScroll = () => {
          if (window.scrollY > 150) {
              setKucukHeader(true);
          } else if (window.scrollY < 10) {
              setKucukHeader(false);
          }
      };
      window.addEventListener('scroll', handleScroll);
      return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const [aktifEkran, setAktifEkran] = useState<EkranTuru>('giris')
  const [kullaniciIdInput, setKullaniciIdInput] = useState('')
  const [sifreInput, setSifreInput] = useState('')
  const [girisHatasi, setGirisHatasi] = useState<string | null>(null)
  const [girisYukleniyor, setGirisYukleniyor] = useState(false)
  const [seciliKomiser, setSeciliKomiser] = useState<any | null>(null)
  
  const [sifreDegistirAcik, setSifreDegistirAcik] = useState(false)
  const [rehberAcik, setRehberAcik] = useState(false)
  const [statuModalAcik, setStatuModalAcik] = useState(false)
  const [acikStatuKategori, setAcikStatuKategori] = useState<string | null>(null)
  const [acikStatuAkordiyon, setAcikStatuAkordiyon] = useState<number | null>(null)

  const [eskiSifre, setEskiSifre] = useState('')
  const [yeniSifre, setYeniSifre] = useState('')
  const [sifremiUnuttumAcik, setSifremiUnuttumAcik] = useState(false)
  const [unuttumSicil, setUnuttumSicil] = useState('');
  const [talepGonderiliyor, setTalepGonderiliyor] = useState(false);

  const sifreTalebiGonder = async (e: React.FormEvent) => {
      e.preventDefault();
      setTalepGonderiliyor(true);
      try {
          let girilenSicil = unuttumSicil.trim();
          
          // Çok kısa sicillerde yine varsayılan bir plaka ekleme opsiyonu (İsteğe bağlı)
          if (/^\d{4,10}$/.test(girilenSicil) && girilenSicil.length < 8 && !girilenSicil.startsWith('35') && !girilenSicil.startsWith('41')) { 
              girilenSicil = '35' + girilenSicil; 
          }

          // 🔥 YENİ ZEKÂ: Komiserin ilini veritabanından çek 🔥
          const { data, error } = await supabase.from('komiserler').select('ad_soyad, sehir').eq('komiser_id', girilenSicil).single();
          
          if (error || !data) {
              alert("Bu sicil numarasına ait bir kayıt bulunamadı!");
              setTalepGonderiliyor(false);
              return;
          }

          const komiserinSehri = data.sehir;

          // 🔥 ŞEHİR MÜHRÜ İLE VERİTABANINA YAZ 🔥
          const { error: insertError } = await supabase.from('sifre_talepleri').insert([{
              komiser_id: girilenSicil,
              ad_soyad: data.ad_soyad,
              durum: 'bekliyor',
              sehir: komiserinSehri
          }]);

          if (!insertError) {
              alert(`✅ Şifre sıfırlama talebiniz ${turkceBuyukHarf(komiserinSehri)} Şube Yönetimine iletildi. Lütfen yöneticinizle iletişime geçerek yeni şifrenizi belirleyiniz.`);
              setSifremiUnuttumAcik(false);
              setUnuttumSicil('');
          } else {
              alert("Talebiniz iletilemedi: " + insertError.message);
          }
      } catch (err) {
          alert("Bağlantı hatası oluştu, lütfen tekrar deneyin.");
      }
      setTalepGonderiliyor(false);
  };
  const [zorunluMazeret, setZorunluMazeret] = useState(false)
  
  const [komiserMaclari, setKomiserMaclari] = useState<any[]>([])
  const [tumAktifMaclar, setTumAktifMaclar] = useState<any[]>([])
  const [tumSezonMaclari, setTumSezonMaclari] = useState<any[]>([])
  const [tumKomiserler, setTumKomiserler] = useState<any[]>([])
  const [tumStatuler, setTumStatuler] = useState<any[]>([]) 
  const [hakemListesi, setHakemListesi] = useState<string[]>([])
  const [gozlemciListesi, setGozlemciListesi] = useState<string[]>([]) 
  
  const [aramaTuruAcik, setAramaTuruAcik] = useState(true)
  const [aramaKomiser, setAramaKomiser] = useState('')
  const [aramaSaha, setAramaSaha] = useState('')
  const [aramaTakim, setAramaTakim] = useState('')
  const [aramaHakem, setAramaHakem] = useState('')
  const [acikAramaMacId, setAcikAramaMacId] = useState<number | null>(null)
  const [macYukleniyor, setMacYukleniyor] = useState(false)
  const [haftaReferanslari, setHaftaReferanslari] = useState<number[]>([])
  const [globalAktifHaftaNo, setGlobalAktifHaftaNo] = useState<number>(1)
  const [haftaTarihAraligi, setHaftaTarihAraligi] = useState<string>('')
  const [arsivAcik, setArsivAcik] = useState(false)
  const [acikHaftalar, setAcikHaftalar] = useState<number[]>([])
  const [tebellugYukleniyor, setTebellugYukleniyor] = useState(false)
  const [mazeretKaydediliyor, setMazeretKaydediliyor] = useState(false)
  const [mazeretKaydedildi, setMazeretKaydedildi] = useState(false)
  const [kompleYokum, setKompleYokum] = useState(false)
  const [mazeretTipi, setMazeretTipi] = useState<'yok' | 'full' | 'secmeli' | 'uzun_sureli' | null>(null)

  // 🔥 UZUN SÜRELİ / ÇOKLU HAFTA MAZERET & ÖNDER ASLAN ÖZEL TEST HAFIZASI 🔥
  const [onderMazeretTestAcik, setOnderMazeretTestAcik] = useState(true)
  const [uzunMazeretModu, setUzunMazeretModu] = useState<'hafta_secimli' | 'suresiz'>('hafta_secimli')
  const [seciliUzunHaftalar, setSeciliUzunHaftalar] = useState<number[]>([])
  const [uzunMazeretNedeni, setUzunMazeretNedeni] = useState<'saglik' | 'sehir_disi' | 'is_gorev' | 'diger'>('saglik')
  const [aktifUzunMazeretHaftalari, setAktifUzunMazeretHaftalari] = useState<number[]>([])

  const temizKomiserSicil = String(seciliKomiser?.komiser_id || '').replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
  const temizKomiserIsim = turkceBuyukHarf(seciliKomiser?.ad_soyad || '')
      .replace(/Ö/g, 'O')
      .replace(/İ/g, 'I')
      .replace(/\s+/g, ' ');
  const kayitliAdminVize = typeof window !== 'undefined' ? String(localStorage.getItem('aktifAdminKodu') || '') : '';
  const isOnderMazeretTestYetkili =
      kayitliAdminVize === 'mankoman' ||
      kayitliAdminVize.startsWith('admin') ||
      temizKomiserSicil === 'mankoman' ||
      temizKomiserSicil.startsWith('admin') ||
      temizKomiserSicil.includes('35262735') ||
      temizKomiserSicil.includes('262735') ||
      (temizKomiserIsim.includes('ONDER') && temizKomiserIsim.includes('ASLAN'));

  const mazeretHedefHaftaHesapla = (sehirKodu: string, aktifHafta: number) => {
      if (isMazeretWindowOpen(sehirKodu)) {
          return aktifHafta + 1;
      }
      const now = new Date();
      const day = now.getDay();
      const nextSunday = new Date(now);
      if (day !== 0) nextSunday.setDate(now.getDate() + (7 - day));
      const hedefCuma = new Date(nextSunday);
      hedefCuma.setDate(nextSunday.getDate() + 5);
      return haftaNoHesapla(hedefCuma.getTime());
  };

  const uzunMazeretNedenEtiketi = (neden?: string) => {
      if (neden === 'saglik') return '🏥 SAĞLIK / AMELİYAT / RAPOR';
      if (neden === 'sehir_disi') return '✈️ ŞEHİR DIŞI / YURT DIŞI / SEYAHAT';
      if (neden === 'is_gorev') return '💼 İŞ / RESMİ GÖREV';
      return '📌 DİĞER UZUN SÜRELİ MAZERET';
  };

  // 🔥 YENİ: MAZERET GEÇMİŞİ HAFIZASI 🔥
  const [mevcutMazeret, setMevcutMazeret] = useState<any | null>(null)
  const [mazeretDuzenleModu, setMazeretDuzenleModu] = useState(false)

  const mazeretiGuncellemeyeBasla = () => {
      if (mevcutMazeret) {
          const kayitliMod = mevcutMazeret.detaylar?.mod || (mevcutMazeret.komple_yok ? 'yok' : 'full');
          setMazeretTipi(kayitliMod);
          setKompleYokum(Boolean(mevcutMazeret.komple_yok));
          setGenelMerkez(mevcutMazeret.detaylar?.genelMerkez ?? true);
          setGenelDeplasman(mevcutMazeret.detaylar?.genelDeplasman ?? false);
          if (mevcutMazeret.detaylar?.gunler) { setGunler(mevcutMazeret.detaylar.gunler); }
          if (kayitliMod === 'uzun_sureli') {
              setUzunMazeretModu(mevcutMazeret.detaylar?.uzunMod === 'suresiz' ? 'suresiz' : 'hafta_secimli');
              setUzunMazeretNedeni(mevcutMazeret.detaylar?.neden || 'saglik');
              setSeciliUzunHaftalar(
                  aktifUzunMazeretHaftalari.length > 0
                      ? aktifUzunMazeretHaftalari
                      : (Array.isArray(mevcutMazeret.detaylar?.seciliHaftalar) ? mevcutMazeret.detaylar.seciliHaftalar : [])
              );
          }
          setMazeretNotu(mevcutMazeret.aciklama || '');
      }
      setMazeretDuzenleModu(true);
  };

  const mazeretiSifirla = () => {
      setMazeretTipi(null); setKompleYokum(false); setGenelMerkez(true); setGenelDeplasman(false); setMazeretNotu('');
      setUzunMazeretModu('hafta_secimli'); setSeciliUzunHaftalar([]); setUzunMazeretNedeni('saglik');
      setGunler({
        cuma: { ...defaultGunDurumu }, cumartesi: { ...defaultGunDurumu }, pazar: { ...defaultGunDurumu },
        pazartesi: { ...defaultGunDurumu }, sali: { ...defaultGunDurumu }, carsamba: { ...defaultGunDurumu }, persembe: { ...defaultGunDurumu }
      });
      setMazeretDuzenleModu(true);
  };
  const [genelMerkez, setGenelMerkez] = useState(true)
  const [genelDeplasman, setGenelDeplasman] = useState(false)
  const [acikStatu, setAcikStatu] = useState<any | null>(null) 
  const [analizAcikMac, setAnalizAcikMac] = useState<any | null>(null);
  const [canliPuanDurumu, setCanliPuanDurumu] = useState<any[]>([]);
  const [analizYukleniyor, setAnalizYukleniyor] = useState(false);

  const analizModaliniAc = async (mac: any) => {
      setAnalizAcikMac(mac);
      setAnalizYukleniyor(true);
      try {
          // Gerçek veritabanımızdan (yeni açtığımız kasadan) canlı veriyi çekiyoruz!
          const { data } = await supabase
              .from('puan_durumlari')
              .select('*')
              .eq('kategori_adi', mac.kategori_adi)
              .order('puan', { ascending: false })
              .order('averaj', { ascending: false });
          setCanliPuanDurumu(data || []);
      } catch (e) { }
      setAnalizYukleniyor(false);
  };

  const analizVerileriniTetikle = async () => {
      if (!analizAcikMac) return;
      setAnalizYukleniyor(true);
      try {
          // 1. TÜRKÇE KARAKTER ZIRHI (İ, I, Ş, Ç sorunlarını kökten çözer)
          const evSahibiKok = (analizAcikMac.ev_sahibi || '').trim().split(' ')[0].toLocaleUpperCase('tr-TR');
          const misafirKok = (analizAcikMac.misafir_takim || '').trim().split(' ')[0].toLocaleUpperCase('tr-TR');
          
          // 2. Yaş grubunu yakala (Örn: "TFF U-15" -> "15")
          const yasGrubuMatch = (analizAcikMac.kategori_adi || '').match(/\d+/);
          const hedefYas = yasGrubuMatch ? yasGrubuMatch[0] : '';
          
          // 3. Supabase'den tüm veriyi çek, kuralcı SQL araması yerine işi JS zekasına bırak!
          const { data: tumVeri, error } = await supabase
              .from('puan_durumlari')
              .select('*');
              
          if (error) {
              alert("Supabase Hatası:\n" + error.message);
              setAnalizYukleniyor(false);
              return;
          }

          // 4. RADAR: Gelen veriler içinde bizim takımların izini sür
          let dogruKategori = '';
          
          if (tumVeri && tumVeri.length > 0) {
              const eslesenTakim = tumVeri.find(t => {
                  const dbTakim = t.takim_adi.toLocaleUpperCase('tr-TR');
                  const dbKategori = t.kategori_adi.toLocaleUpperCase('tr-TR');
                  // Yaş grubuna göre eşleşmeyi sağla (Örn: U15 Altay'ı U14 grubunda bulmasın)
                  const yasUyuyorMu = hedefYas ? dbKategori.includes(hedefYas) : true;
                  
                  return (dbTakim.includes(evSahibiKok) || dbTakim.includes(misafirKok)) && yasUyuyorMu;
              });
              
              if (eslesenTakim) {
                  dogruKategori = eslesenTakim.kategori_adi; // Örn: "U15 GELİŞİM LİGİ 6. GRUP"
              }
          }

          // 5. FİLİTRELE VE EKRANA BAS
          if (dogruKategori) {
              const grupTablosu = tumVeri
                  .filter(t => t.kategori_adi === dogruKategori)
                  .sort((a, b) => b.puan - a.puan || (b.averaj - a.averaj));
                  
              setCanliPuanDurumu(grupTablosu);
          } else {
              setCanliPuanDurumu([]);
              alert(`Veritabanında "${evSahibiKok}" takımına (Yaş Grubu: ${hedefYas || 'Genel'}) ait bir lig tablosu bulunamadı!`);
          }

      } catch (e: any) {
          alert("Beklenmeyen Hata: " + e.message);
      }
      setAnalizYukleniyor(false);
  };
  const [arsivTamEkranMac, setArsivTamEkranMac] = useState<any | null>(null) 
  const [acikBordroAy, setAcikBordroAy] = useState<string | null>(null) 
  const [tamEkranBordroAy, setTamEkranBordroAy] = useState<string | null>(null) 
  const [acikIstatistikKategori, setAcikIstatistikKategori] = useState<string | null>(null)
  const [acikIstatistikMacId, setAcikIstatistikMacId] = useState<number | null>(null)
  const [istatistikHakemArama, setIstatistikHakemArama] = useState('')

  const [tcKimlik, setTcKimlik] = useState('')
  const [bankaAdi, setBankaAdi] = useState('')
  const [subeKodu, setSubeKodu] = useState('')
  const [hesapNo, setHesapNo] = useState('')
  const [ibanNo, setIbanNo] = useState('')
  const [finansKaydediliyor, setFinansKaydediliyor] = useState(false)

  // BORDRO HAFIZA DURUMLARI
  const [profUcretDurumlari, setProfUcretDurumlari] = useState<Record<number, string>>({})
  const [icMacDurumlari, setIcMacDurumlari] = useState<Record<string, string>>({})
  const [disMacDurumlari, setDisMacDurumlari] = useState<Record<string, string>>({})

  const defaultGunDurumu = { active: false, merkez: true, deplasman: false, tumGun: false, baslangic: '09:00', bitis: '22:00' }
  const [gunler, setGunler] = useState<Record<string, any>>({
    cuma: { ...defaultGunDurumu }, cumartesi: { ...defaultGunDurumu }, pazar: { ...defaultGunDurumu },
    pazartesi: { ...defaultGunDurumu }, sali: { ...defaultGunDurumu }, carsamba: { ...defaultGunDurumu }, persembe: { ...defaultGunDurumu }
  })

  const [mazeretNotu, setMazeretNotu] = useState('')
  const [acikSkorMacId, setAcikSkorMacId] = useState<number | null>(null)
  const [onizlemeModu, setOnizlemeModu] = useState<boolean>(false);
  const [pilotAsamaTab, setPilotAsamaTab] = useState<'hizli' | 'detayli'>('hizli');
  const [pilotKlasikGorunum, setPilotKlasikGorunum] = useState<boolean>(false);
  const [evSkor, setEvSkor] = useState<string>('')
  const [misafirSkor, setMisafirSkor] = useState<string>('')
  const [macDurumu, setMacDurumu] = useState<'' | 'oynandi' | 'yarida_kaldi' | 'oynanmadi' | 'takimlar_cikmadi'>('')
  const [olayDurumu, setOlayDurumu] = useState<'olaysiz' | 'teknik_olay' | 'emniyetlik_olay' | 'hava_muhalefeti' | 'saha_sorunu'>('olaysiz')
  const [raporNotu, setRaporNotu] = useState('')
  
  // 🔥 FOTOĞRAF MOTORU İÇİN STATE GÜNCELLEMELERİ 🔥
  const [ekRaporFotolar, setEkRaporFotolar] = useState<Record<string, string>>({}); 
  const [ekRaporDosyalar, setEkRaporDosyalar] = useState<Record<string, File>>({}); 

  const defaultRaporDetay = {
    hakem: '', y_hakem_1: '', y_hakem_2: '', hakem_4: '', gozlemci: '', 
    saglik: '', guvenlik: '', guvenlik_amiri: '', guvenlik_telefon: '', saglik_adi: '', saglik_telefon: '', 
    islem_saati: 0,
    ihrac_ev: [{forma: '', isim: '', lisans: ''}, {forma: '', isim: '', lisans: ''}],
    ihrac_mis: [{forma: '', isim: '', lisans: ''}, {forma: '', isim: '', lisans: ''}],
    tff_not: '', detayli_kaydedildi: false,
    gelisim_sorular: { ambulans: null, doktor: null, anons: null, sedyeci: null, degerlendirme: '', soyunma_odasi: null, oyun_alani: null, kale_aglari: null, saha_cizgileri: null, kose_gonderleri: null, teknik_alan: null, yedek_kulubeleri: null, skor_tabelasi: null, oyuncu_degistirme: null, isim_listeleri: null, forma_setleri: null, wc_hijyen: null, misafir_gelis_gidis: '', soyunma_odasi_kisitlama: null, misafir_tribun_yer: null, guvenlik_sayisi: '', isletimsel_1: '', isletimsel_2: '', isletimsel_3: '', olumsuz_diger: '' },
    gelisim_fotolar: {}, 
    ek_raporlar: []
  };
  
  const [raporDetay, setRaporDetay] = useState<any>(defaultRaporDetay);
  const [skorKaydediliyor, setSkorKaydediliyor] = useState(false)
  const [gonderimAnimasyon, setGonderimAnimasyon] = useState<GonderimAnimasyonDurumu | null>(null);
  // 🔥 MAÇ ÖNÜ KAYITLARI (DİJİTAL AJANDA) — DETAYLI IFAB MODU SADECE 35262735 (ÖNDER ASLAN) İÇİN AKTİFTİR 🔥
  const isOnderAslan = String(seciliKomiser?.komiser_id || '').replace(/\s+/g, '') === '35262735';

  const IHRAC_SEBEPLERI_HARITASI: Record<string, Array<{ deger: string; etiket: string; kisa: string; cumle: string }>> = {
      futbolcu_direkt_kirmizi: [
          { deger: 'dogso_el', etiket: 'DOGSO - Bariz Gol Şansını Elle Engelleme', kisa: 'DOGSO (Elle)', cumle: 'bariz gol şansını elle oynayarak engellemesi nedeniyle ' },
          { deger: 'dogso_faul', etiket: 'DOGSO - Bariz Gol Şansını Faulle Engelleme', kisa: 'DOGSO (Faulle)', cumle: 'bariz gol şansını faulle engellemesi nedeniyle ' },
          { deger: 'ciddi_faul', etiket: 'Ciddi Faullü Oyun (Rakibe Sert / Taban Müdahale)', kisa: 'Ciddi Faullü Oyun', cumle: 'rakibine yaptığı sert ve sağlığını tehlikeye atan müdahale (ciddi faullü oyun) nedeniyle ' },
          { deger: 'siddetli_darbe', etiket: 'Şiddetli Hareket (Darbe / Yumruk / Tekme / Kafa)', kisa: 'Şiddetli Hareket / Darbe', cumle: 'rakibine yönelik şiddetli hareketi (fiili darbesi) nedeniyle ' },
          { deger: 'fiili_kavga', etiket: 'Fiili Kavgaya Karışma', kisa: 'Fiili Kavga', cumle: 'saha içerisinde yaşanan fiili kavgaya karışması nedeniyle ' },
          { deger: 'tukurme_isirma', etiket: 'Tükürme veya Isırma', kisa: 'Tükürme / Isırma', cumle: 'rakibine/sahadaki kişiye tükürmesi nedeniyle ' },
          { deger: 'hakeme_kufur_hakaret', etiket: 'Hakeme Küfür, Hakaret veya Küçük Düşürücü Hareket', kisa: 'Hakeme Küfür/Hakaret', cumle: 'müsabaka hakemine yönelik küfür ve hakaret içeren söylemleri nedeniyle ' },
          { deger: 'rakibe_kufur_hakaret', etiket: 'Rakibe veya Diğer Kişilere Küfür / Hakaret', kisa: 'Rakibe Küfür/Hakaret', cumle: 'rakip oyuncuya yönelik küfür ve hakaret etmesi nedeniyle ' },
          { deger: 'cisim_firlatma', etiket: 'Top veya Yabancı Cisim Fırlatma (Aşırı Güçle)', kisa: 'Cisim/Top Fırlatma', cumle: 'şiddetli şekilde top/yabancı cisim fırlatması nedeniyle ' },
          { deger: 'ozel_sebep', etiket: '✍️ Diğer (Sebebi Kendim Yazacağım)', kisa: 'Özel Sebep', cumle: '' }
      ],
      futbolcu_2_sari: [
          { deger: 'kontrolsuz_faul', etiket: 'Kontrolsüz Faul (Rakibe Dikkatsiz / Sert Faul)', kisa: 'Kontrolsüz Faul', cumle: 'rakibine yaptığı kontrolsüz faul nedeniyle ' },
          { deger: 'spa_umut_vadeden', etiket: 'Umut Vadeden Atağı Kesme (Faulle veya Elle - SPA)', kisa: 'Umut Vadeden Atak (SPA)', cumle: 'rakibin umut vadeden atağını kesmesi nedeniyle ' },
          { deger: 'sportmenlik_disi', etiket: 'Sportmenliğe Aykırı Hareket (İtişme / Tartışma / Aldatma)', kisa: 'Sportmenlik Dışı Hareket', cumle: 'sportmenliğe aykırı hareketi nedeniyle ' },
          { deger: 'hakeme_itiraz', etiket: 'Hakem Kararlarına Sözlü veya Eylemli İtiraz', kisa: 'Hakeme İtiraz', cumle: 'hakem kararına yönelik itirazları nedeniyle ' },
          { deger: 'zaman_gecirme', etiket: 'Oyunun Yeniden Başlamasını Geciktirme / Zaman Geçirme', kisa: 'Zaman Geçirme', cumle: 'oyunun yeniden başlamasını geciktirmesi nedeniyle ' },
          { deger: 'mesafe_ihlali', etiket: 'Serbest Vuruş / Taç / Köşe Vuruşunda Mesafe İhlali', kisa: 'Mesafe İhlali', cumle: 'oyun yeniden başlarken gerekli mesafeyi ihlal etmesi nedeniyle ' },
          { deger: 'izinsiz_giris_cikis', etiket: 'Hakem İzni Olmadan Oyun Alanına Girme / Çıkma', kisa: 'İzinsiz Giriş/Çıkış', cumle: 'hakemin izni olmaksızın oyun alanına girmesi/terk etmesi nedeniyle ' },
          { deger: 'asiri_gol_sevinci', etiket: 'Aşırı Gol Sevinci (Forma Çıkarma / Tel Örgüye Çıkma)', kisa: 'Forma Çıkarma / Sevinci', cumle: 'kural dışı gol sevinci (formasını çıkarması/tel örgüye yönelmesi) nedeniyle ' },
          { deger: 'ozel_sebep', etiket: '✍️ Diğer (Sebebi Kendim Yazacağım)', kisa: 'Özel Sebep', cumle: '' }
      ],
      gorevli_direkt_kirmizi: [
          { deger: 'kulube_sahaya_girip_itiraz', etiket: 'Oyun Alanına İzinsiz Girerek Hakeme İtiraz / Müdahale', kisa: 'Sahaya Girip İtiraz', cumle: 'oyun alanına izinsiz girerek müsabaka hakemine karşı itiraz ve müdahalede bulunması nedeniyle ' },
          { deger: 'kulube_hakeme_kufur', etiket: 'Hakemlere Yönelik Küfür, Hakaret veya Saldırgan Tavır', kisa: 'Hakeme Küfür/Hakaret', cumle: 'müsabaka hakemlerine yönelik küfür, hakaret ve saldırgan tavırları nedeniyle ' },
          { deger: 'kulube_fiziksel_kavga', etiket: 'Rakip Oyuncu veya Teknik Ekibe Fiziksel Müdahale / Kavga', kisa: 'Fiziksel Müdahale / Kavga', cumle: 'rakip takım mensuplarına yönelik fiziksel müdahalesi ve kavgaya karışması nedeniyle ' },
          { deger: 'kulube_rakibe_kufur', etiket: 'Rakip Kulübeye veya Oyunculara Küfür / Hakaret', kisa: 'Rakibe Küfür/Hakaret', cumle: 'rakip yedek kulübesine/oyuncularına yönelik küfür ve hakaretleri nedeniyle ' },
          { deger: 'kulube_oyunu_engelleme', etiket: 'Oyunun Başlamasını Engelleme (Topu Tutma / Vurma)', kisa: 'Oyunu Engelleme', cumle: 'topa müdahale ederek oyunun yeniden başlamasını kasten engellemesi nedeniyle ' },
          { deger: 'kulube_cisim_tekme', etiket: 'Sahaya Şişe / Cisim Fırlatma veya Malzeme Tekmeleme', kisa: 'Cisim Fırlatma / Tekmeleme', cumle: 'oyun alanına/kenarına su şişesi veya cisim fırlatması/tekmelemesi nedeniyle ' },
          { deger: 'kulube_tukurme', etiket: 'Tükürme veya Şiddetli Hareket', kisa: 'Tükürme / Şiddetli Hareket', cumle: 'şiddetli hareketi nedeniyle ' },
          { deger: 'ozel_sebep', etiket: '✍️ Diğer (Sebebi Kendim Yazacağım)', kisa: 'Özel Sebep', cumle: '' }
      ],
      gorevli_2_sari: [
          { deger: 'kulube_teknik_alan', etiket: 'Teknik Alan Sınırlarını Açıkça / Israrla İhlal Etme', kisa: 'Teknik Alan İhlali', cumle: 'teknik alan sınırlarını ısrarla ihlal etmesi nedeniyle ' },
          { deger: 'kulube_itiraz', etiket: 'Hakem Kararlarına Sözlü veya Eylemli İtiraz', kisa: 'Hakeme İtiraz', cumle: 'müsabaka hakeminin kararlarına yönelik devam eden itirazları nedeniyle ' },
          { deger: 'kulube_alkis_jest', etiket: 'Hakeme Yönelik Alaycı Alkış veya Kışkırtıcı Jest/Mimik', kisa: 'Alaycı Alkış / Jest', cumle: 'hakem kararlarına yönelik provokatif el-kol hareketleri/alkış tepkisi nedeniyle ' },
          { deger: 'kulube_tahrik', etiket: 'Rakip Teknik Alan veya Tribüne Sorumsuz / Tahrikkar Tavır', kisa: 'Tahrikkar Davranış', cumle: 'rakip teknik alana/tribünlere yönelik sportmenlik dışı ve tahrik edici davranışları nedeniyle ' },
          { deger: 'kulube_geciktirme', etiket: 'Takımı Adına Oyunun Yeniden Başlamasını Geciktirme', kisa: 'Oyunu Geciktirme', cumle: 'oyunun yeniden başlamasını geciktirmeye yönelik tutumu nedeniyle ' },
          { deger: 'ozel_sebep', etiket: '✍️ Diğer (Sebebi Kendim Yazacağım)', kisa: 'Özel Sebep', cumle: '' }
      ]
  };

  const getIhracSebepListesi = (kisiTuru: 'futbolcu' | 'gorevli', neden: '2_sari' | 'direkt_kirmizi') => {
      return IHRAC_SEBEPLERI_HARITASI[`${kisiTuru}_${neden}`] || [];
  };

  const getIhracSebepBilgisi = (sebepKodu?: string) => {
      if (!sebepKodu) return null;
      for (const grup of Object.values(IHRAC_SEBEPLERI_HARITASI)) {
          const bulunan = grup.find((x) => x.deger === sebepKodu);
          if (bulunan) return bulunan;
      }
      return null;
  };

  const IHRAC_TUTUM_KISA_ETIKET: Record<string, string> = {
      sorunsuz: 'Sorunsuz terk etti',
      itiraz_gecikmeli: 'İtiraz etti / Geç çıktı',
      hakeme_uzerine_yurume: 'Hakemin üzerine yürüdü',
      hakeme_kufur: 'Hakeme küfür/hakaret',
      rakibe_kufur_saldiri: 'Rakibe küfür/tepki',
      tribune_tepki: 'Tribüne küfür/tepki',
      kulube_tekme_cisim: 'Kulübeyi/malzemeyi tekmeledi',
      saha_disi_cikmadi: 'Çıkmamakta direndi',
      ozel: 'Özel tutum notu'
  };

  const [macOnuAcikMac, setMacOnuAcikMac] = useState<any | null>(null);
  const [macOnuForm, setMacOnuForm] = useState<{
      hakem: string;
      y_hakem_1: string;
      y_hakem_2: string;
      hakem_4: string;
      gozlemci: string;
      saglik: string;
      guvenlik: string;
      ozel_not: string;
      mac_onu_ihraclar: Array<{
          id: number;
          takim: 'ev' | 'mis';
          forma: string;
          dakika?: string;
          neden?: '2_sari' | 'direkt_kirmizi';
          sebep?: string;
          sebep_ozel?: string;
          tutum?: string;
          tutum_detay?: string;
      }>;
  }>({
      hakem: '',
      y_hakem_1: '',
      y_hakem_2: '',
      hakem_4: '',
      gozlemci: '',
      saglik: '',
      guvenlik: '',
      ozel_not: '',
      mac_onu_ihraclar: []
  });

  const [macOnuIhracPanel, setMacOnuIhracPanel] = useState<{
      acik: boolean;
      duzenlenenId: number | null;
      takim: 'ev' | 'mis';
      kisiTuru: 'futbolcu' | 'gorevli';
      forma: string;
      gorev: string;
      dakika: string;
      neden: '2_sari' | 'direkt_kirmizi';
      sebep: string;
      sebep_ozel: string;
      tutum: string;
      tutum_detay: string;
  }>({
      acik: false,
      duzenlenenId: null,
      takim: 'ev',
      kisiTuru: 'futbolcu',
      forma: '',
      gorev: 'TEKNİK SORUMLU',
      dakika: '',
      neden: 'direkt_kirmizi',
      sebep: '',
      sebep_ozel: '',
      tutum: 'sorunsuz',
      tutum_detay: ''
  });
  const [macOnuKaydediliyor, setMacOnuKaydediliyor] = useState(false);

  const macOnuIhracCumlesiUret = (
      mac: any,
      kayit: {
          takim: 'ev' | 'mis';
          forma: string;
          dakika?: string;
          neden?: string;
          sebep?: string;
          sebep_ozel?: string;
          tutum?: string;
          tutum_detay?: string;
      }
  ) => {
      const takimAdi = kayit.takim === 'ev'
          ? turkceBuyukHarf(mac?.ev_sahibi || 'EV SAHİBİ')
          : turkceBuyukHarf(mac?.misafir_takim || 'MİSAFİR TAKIM');
      const dk = String(kayit.dakika || '').trim();
      const zamanMetni = dk === 'MS'
          ? 'Müsabaka bitiminde'
          : dk === 'DA'
          ? 'Devre arasında'
          : dk !== ''
          ? `Müsabakanın ${dk}. dakikasında`
          : 'Müsabaka esnasında';

      const formaBilgisi = String(kayit.forma || '').trim();
      const kisiMetni = KULUBE_IHRAC_GOREVLERI.includes(formaBilgisi)
          ? `${takimAdi} yedek kulübesinden (${formaBilgisi})`
          : `${takimAdi} takımından ${formaBilgisi || '?'} forma numaralı oyuncu`;

      let sebepMetni = '';
      if (kayit.sebep === 'ozel_sebep') {
          const ozelSebepTemiz = String(kayit.sebep_ozel || '').trim().replace(/\.+$/, '');
          if (ozelSebepTemiz) {
              sebepMetni = ozelSebepTemiz.toLocaleLowerCase('tr-TR').endsWith('nedeniyle')
                  ? `${ozelSebepTemiz} `
                  : `${ozelSebepTemiz} nedeniyle `;
          }
      } else {
          const sebepObj = getIhracSebepBilgisi(kayit.sebep);
          if (sebepObj?.cumle) sebepMetni = sebepObj.cumle;
      }

      const kartMetni = kayit.neden === '2_sari'
          ? 'ikinci sarı karttan kırmızı kartla ihraç edilmiştir.'
          : 'direkt kırmızı kartla ihraç edilmiştir.';

      const tutum = kayit.tutum || 'sorunsuz';
      const temizDetay = String(kayit.tutum_detay || '').trim().replace(/^["“”']+|[”"']+$/g, '').trim();
      let tutumCumlesi = '';

      switch (tutum) {
          case 'sorunsuz':
              tutumCumlesi = dk === 'MS'
                  ? 'İhraç kararının ardından herhangi bir olumsuz tavır ve tutum sergilemeden soyunma odasına gitmiştir.'
                  : 'İhraç kararının ardından herhangi bir olumsuz tavır ve tutum sergilemeden oyun alanını sorunsuz şekilde terk etmiştir.';
              break;
          case 'itiraz_gecikmeli':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından müsabaka hakemine yoğun itirazlarda bulunmuş (${temizDetay}) ve oyun alanını gecikmeli olarak terk etmiştir.`
                  : 'İhraç kararının ardından müsabaka hakemine yoğun itirazlarda bulunarak oyun alanını gecikmeli şekilde terk etmiştir.';
              break;
          case 'hakeme_uzerine_yurume':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından müsabaka hakeminin üzerine yürüyerek yoğun tepki göstermiş (${temizDetay}) ve araya girilmesiyle oyun alanından uzaklaştırılmıştır.`
                  : 'İhraç kararının ardından agresif bir tavırla müsabaka hakeminin üzerine yürümüş, araya girilmesiyle oyun alanından uzaklaştırılmıştır.';
              break;
          case 'hakeme_kufur':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından müsabaka hakemlerine yönelik "${temizDetay}" diyerek küfür/hakaret etmiş ve sonrasında oyun alanından ayrılmıştır.`
                  : 'İhraç kararının ardından müsabaka hakemlerine yönelik küfür ve hakaret içeren sözler söyleyerek oyun alanını terk etmiştir.';
              break;
          case 'rakibe_kufur_saldiri':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından rakip oyuncuya/kulübeye yönelik "${temizDetay}" şeklinde küfür ve sportmenlik dışı tepkide bulunmuştur.`
                  : 'İhraç kararının ardından rakip takım oyuncusuna/kulübesine yönelik küfür ve sportmenlik dışı tavırlarda bulunmuştur.';
              break;
          case 'tribune_tepki':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından oyun alanından çıkarken tribünlere yönelerek "${temizDetay}" şeklinde söz ve tavırlarda bulunmuştur.`
                  : 'İhraç kararının ardından oyun alanından çıkarken tribünlere yönelik tahrik edici söz ve hareketlerde bulunmuştur.';
              break;
          case 'kulube_tekme_cisim':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından oyun alanını terk ederken agresif tavırlar sergileyerek ${temizDetay.endsWith('.') ? temizDetay : `${temizDetay}.`}`
                  : 'İhraç kararının ardından oyun alanını terk ederken yedek kulübesine/kenardaki malzemelere tekme atarak agresif tavırlar sergilemiştir.';
              break;
          case 'saha_disi_cikmadi':
              tutumCumlesi = temizDetay
                  ? `İhraç kararının ardından oyun alanını terk etmemekte direnmiş; ${temizDetay.endsWith('.') ? temizDetay : `${temizDetay}.`}`
                  : 'İhraç kararının ardından oyun alanını terk etmemekte direnmiş, takım arkadaşları ve yedek kulübesinin müdahalesiyle saha dışına çıkarılmıştır.';
              break;
          case 'ozel':
              tutumCumlesi = temizDetay
                  ? `İhraç sonrasında ${temizDetay.endsWith('.') ? temizDetay : `${temizDetay}.`}`
                  : '';
              break;
          default:
              tutumCumlesi = '';
      }

      return `${zamanMetni} ${kisiMetni} ${sebepMetni}${kartMetni}${tutumCumlesi ? ` ${tutumCumlesi}` : ''}`;
  };

  const macOnuPenceresiAc = (mac: any) => {
      let detay: any = {};
      try { if (typeof mac.tff_rapor_detaylari === 'string') detay = JSON.parse(mac.tff_rapor_detaylari); else if (mac.tff_rapor_detaylari) detay = mac.tff_rapor_detaylari; } catch(e) {}
      
      setMacOnuForm({
          hakem: detay.hakem || '',
          y_hakem_1: detay.y_hakem_1 || '',
          y_hakem_2: detay.y_hakem_2 || '',
          hakem_4: detay.hakem_4 || '',
          gozlemci: detay.gozlemci || '',
          saglik: detay.saglik || '',
          guvenlik: detay.guvenlik || '',
          ozel_not: detay.ozel_not ?? mac.rapor_notu ?? '',
          mac_onu_ihraclar: Array.isArray(detay.mac_onu_ihraclar) ? detay.mac_onu_ihraclar : []
      });
      setMacOnuIhracPanel({
          acik: false,
          duzenlenenId: null,
          takim: 'ev',
          kisiTuru: 'futbolcu',
          forma: '',
          gorev: 'TEKNİK SORUMLU',
          dakika: '',
          neden: 'direkt_kirmizi',
          sebep: '',
          sebep_ozel: '',
          tutum: 'sorunsuz',
          tutum_detay: ''
      });
      setMacOnuAcikMac(mac);
  };

  const macOnuKaydetSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!macOnuAcikMac) return;
      setMacOnuKaydediliyor(true);
      try {
          let mevcutDetay: any = {};
          try { if (typeof macOnuAcikMac.tff_rapor_detaylari === 'string') mevcutDetay = JSON.parse(macOnuAcikMac.tff_rapor_detaylari); else if (macOnuAcikMac.tff_rapor_detaylari) mevcutDetay = macOnuAcikMac.tff_rapor_detaylari; } catch(e) {}
          
          const temizDeger = (val: string) => (!val || val === 'YENI_KAYIT') ? '' : turkceBuyukHarf(val).trim();

          let nihaiOnIhraclar = [...(Array.isArray(macOnuForm.mac_onu_ihraclar) ? macOnuForm.mac_onu_ihraclar : [])];
          if (macOnuIhracPanel.acik) {
              const acikForma = macOnuIhracPanel.kisiTuru === 'futbolcu' ? macOnuIhracPanel.forma.trim() : macOnuIhracPanel.gorev;
              if (acikForma !== '') {
                  const acikKayit = isOnderAslan
                      ? {
                            id: macOnuIhracPanel.duzenlenenId ?? Date.now(),
                            takim: macOnuIhracPanel.takim,
                            forma: acikForma,
                            dakika: macOnuIhracPanel.dakika.trim(),
                            neden: macOnuIhracPanel.neden,
                            sebep: macOnuIhracPanel.sebep,
                            sebep_ozel: macOnuIhracPanel.sebep_ozel.trim(),
                            tutum: macOnuIhracPanel.tutum,
                            tutum_detay: macOnuIhracPanel.tutum_detay.trim()
                        }
                      : {
                            id: macOnuIhracPanel.duzenlenenId ?? Date.now(),
                            takim: macOnuIhracPanel.takim,
                            forma: acikForma,
                            dakika: macOnuIhracPanel.dakika.trim()
                        };

                  if (macOnuIhracPanel.duzenlenenId !== null) {
                      nihaiOnIhraclar = nihaiOnIhraclar.map((x) => x.id === macOnuIhracPanel.duzenlenenId ? acikKayit : x);
                  } else {
                      nihaiOnIhraclar.push(acikKayit);
                  }
              }
          }

          const ihracTablosuSenkronla = (takimTipi: 'ev' | 'mis', mevcutListeHam: any[]) => {
              const mevcutDolu = (Array.isArray(mevcutListeHam) ? mevcutListeHam : []).filter(
                  (x: any) => x && (String(x.forma || '').trim() !== '' || String(x.isim || '').trim() !== '' || String(x.lisans || '').trim() !== '')
              );
              const takimOnIhraclari = nihaiOnIhraclar.filter((x) => x.takim === takimTipi);
              const kullanilanIndeksler = new Set<number>();

              const yeniTablo = takimOnIhraclari.map((item) => {
                  const eslesenIdx = mevcutDolu.findIndex(
                      (m: any, idx: number) => !kullanilanIndeksler.has(idx) && String(m.forma || '').trim() === item.forma
                  );
                  if (eslesenIdx !== -1) {
                      kullanilanIndeksler.add(eslesenIdx);
                      return {
                          ...mevcutDolu[eslesenIdx],
                          forma: item.forma,
                          dakika: item.dakika || mevcutDolu[eslesenIdx]?.dakika || ''
                      };
                  }
                  return {
                      forma: item.forma,
                      isim: '',
                      lisans: '',
                      dakika: item.dakika || ''
                  };
              });

              mevcutDolu.forEach((m: any, idx: number) => {
                  if (!kullanilanIndeksler.has(idx) && (String(m.isim || '').trim() !== '' || String(m.lisans || '').trim() !== '')) {
                      yeniTablo.push(m);
                  }
              });

              return yeniTablo.length > 0 ? yeniTablo : [{ forma: '', isim: '', lisans: '' }, { forma: '', isim: '', lisans: '' }];
          };

          const guncelDetay = {
              ...mevcutDetay,
              hakem: temizDeger(macOnuForm.hakem),
              y_hakem_1: temizDeger(macOnuForm.y_hakem_1),
              y_hakem_2: temizDeger(macOnuForm.y_hakem_2),
              hakem_4: temizDeger(macOnuForm.hakem_4),
              gozlemci: temizDeger(macOnuForm.gozlemci),
              saglik: macOnuForm.saglik,
              guvenlik: macOnuForm.guvenlik,
              ozel_not: macOnuForm.ozel_not,
              mac_onu_ihraclar: nihaiOnIhraclar,
              ihrac_ev: ihracTablosuSenkronla('ev', mevcutDetay.ihrac_ev),
              ihrac_mis: ihracTablosuSenkronla('mis', mevcutDetay.ihrac_mis)
          };
          
          const payload: any = { 
              tff_rapor_detaylari: JSON.stringify(guncelDetay),
              rapor_notu: macOnuAcikMac.skor_girildi ? macOnuAcikMac.rapor_notu : null
          };
          const { error } = await supabase.from('musabakalar').update(payload).eq('id', macOnuAcikMac.id);
          if (error) throw error;

          const hedefSehir = seciliKomiser?.sehir || aktifSehir || 'izmir';
          const girilenHakemler = Array.from(
              new Set(
                  [guncelDetay.hakem, guncelDetay.y_hakem_1, guncelDetay.y_hakem_2, guncelDetay.hakem_4]
                      .map((h: any) => temizHakem(h))
                      .filter((h: string) => h.length > 2 && h !== 'YENI_KAYIT' && !h.includes('SEÇ') && !h.includes('YAZ'))
              )
          );

          for (const ad of girilenHakemler) {
              const sonucH = await veritabaninaKisiEkle('hakemler', ad, hedefSehir);
              if (sonucH.isim) {
                  setHakemListesi((prev: string[]) => {
                      if (prev.some((x: string) => aramaNormalize(x) === aramaNormalize(sonucH.isim))) return prev;
                      return [...prev, sonucH.isim].sort((a: string, b: string) => a.localeCompare(b, 'tr-TR'));
                  });
              }
          }

          const girilenGozlemci = temizHakem(guncelDetay.gozlemci);
          if (girilenGozlemci.length > 2 && girilenGozlemci !== 'YENI_KAYIT' && !girilenGozlemci.includes('SEÇ') && !girilenGozlemci.includes('YAZ')) {
              const sonucG = await veritabaninaKisiEkle('gozlemciler', girilenGozlemci, hedefSehir);
              if (sonucG.isim) {
                  setGozlemciListesi((prev: string[]) => {
                      if (prev.some((x: string) => aramaNormalize(x) === aramaNormalize(sonucG.isim))) return prev;
                      return [...prev, sonucG.isim].sort((a: string, b: string) => a.localeCompare(b, 'tr-TR'));
                  });
              }
          }
          
          alert("✅ Bilgiler ajanda hafızasına alındı! Siz Hızlı Skoru onaylayıp gönderene kadar Admin paneline yansımaz.");
          const guncellenmisMac = { ...macOnuAcikMac, ...payload };
          setKomiserMaclari((prev: any[]) => prev.map((m: any) => m.id === macOnuAcikMac.id ? guncellenmisMac : m));
          setMacOnuAcikMac(null);
      } catch(err: any) { alert("Hata: " + err.message); }
      setMacOnuKaydediliyor(false);
  };

  // 🔥 WHATSAPP KOPYALAMA MOTORU (HIZLI NOT VE OLAY DETAYI KESİNLİKLE YER ALMAZ) 🔥
  const macKopyala = (mac: any) => {
      const lig = turkceBuyukHarf(mac.kategori_adi);
      const saatStr = guvenliSaat(mac.saat); 
      const saha = turkceBuyukHarf(mac.saha);
      
      let evSkor = (mac.mac_durumu === 'oynandi' && mac.ev_sahibi_skor !== null) ? mac.ev_sahibi_skor : '-';
      let misSkor = (mac.mac_durumu === 'oynandi' && mac.misafir_skor !== null) ? mac.misafir_skor : '-';
      let evTakim = turkceBuyukHarf(mac.ev_sahibi);
      let misTakim = turkceBuyukHarf(mac.misafir_takim);
      
      let durumNotu = "MÜSABAKA SONUCU";
      
      if (mac.mac_durumu === 'iptal_edildi') {
          durumNotu = "MÜSABAKA İPTAL EDİLMİŞTİR.";
      } 
      else if (mac.mac_durumu === 'oynanmadi') {
          durumNotu = "MÜSABAKA OYNANMAMIŞTIR.";
      } 
      else if (mac.mac_durumu === 'yarida_kaldi') {
          durumNotu = "MÜSABAKA YARIDA KALMIŞTIR / TATİL EDİLMİŞTİR.";
      } 
      else if (mac.mac_durumu === 'takimlar_cikmadi') {
          durumNotu = "TAKIM(LAR) SAHAYA ÇIKMAMIŞTIR.";
      }
      
      const metin = `${lig}\nSaat: ${saatStr}\nSaha: ${saha}\n\n${evTakim}: ${evSkor}\n${misTakim}: ${misSkor}\n\n${durumNotu}`;
      
      navigator.clipboard.writeText(metin).then(() => {
          alert("Maç bilgileri kopyalandı! WhatsApp'a yapıştırabilirsiniz.");
      }).catch(() => {
          alert("Kopyalama başarısız oldu, lütfen manuel kopyalayınız.");
      });
  };
  // ==========================================
  // HESAPLAMALAR VE TARİH BEYNİ (TAMAMLANAN GÖREV ANINDA KALKAR)
  // ==========================================
  const [tamamlananSkorGoster, setTamamlananSkorGoster] = useState(false);

  const gorevTamamlandiMi = (mac: any) => {
      if (!mac) return false;
      if (mac.mac_durumu === 'iptal_edildi') return true;
      if (!mac.tebellug_edildi) return false;
      if (!mac.skor_girildi) return false;
      if (detayliRaporGosterilirMi(mac.kategori_adi)) {
          const parsed = parseDetay(mac.tff_rapor_detaylari);
          if (!parsed.detayli_kaydedildi) return false;
      }
      return true;
  };

  let gecerliAktifMaclar: any[] = [];
  let buHaftaTamamlananMaclar: any[] = [];
  const gecmisHaftalar: Record<number, any[]> = {};

  if (seciliKomiser && Array.isArray(komiserMaclari)) {
    komiserMaclari.forEach((mac: any) => {
      if (!mac || !mac.tarih) return; 
      const macCuma = cumaBul(mac.tarih);
      const macHaftaNo = haftaNoHesapla(macCuma);

      if (!gorevTamamlandiMi(mac)) {
        // Henüz tamamlanmamış görevler (yeni açıklananlar dahil) aktif Görev Kartım'da durur
        gecerliAktifMaclar.push(mac);
      } else if (macHaftaNo >= 0) {
        // Skor + Rapor tamamlandığı anda Görev Kartım'dan kalkar ve Geçmiş Maç Arşivi'ne geçer!
        if (!gecmisHaftalar[macHaftaNo]) gecmisHaftalar[macHaftaNo] = [];
        gecmisHaftalar[macHaftaNo].push(mac);
        if (macHaftaNo === globalAktifHaftaNo && mac.mac_durumu !== 'iptal_edildi') {
            buHaftaTamamlananMaclar.push(mac);
        }
      }
    });
  }

  gecerliAktifMaclar.sort(siralamaFiltresi);
  buHaftaTamamlananMaclar.sort(siralamaFiltresi);
  Object.keys(gecmisHaftalar).forEach((haftaNoStr: string) => { 
      const haftaNo = Number(haftaNoStr);
      gecmisHaftalar[haftaNo].sort(siralamaFiltresi); 
  });

  const aktifKartHaftaNo = gecerliAktifMaclar.length > 0
      ? Math.max(...gecerliAktifMaclar.map((m: any) => haftaNoHesapla(cumaBul(m.tarih))), globalAktifHaftaNo)
      : globalAktifHaftaNo;

  const tebellugEdilenMaclar = Array.isArray(gecerliAktifMaclar) ? gecerliAktifMaclar.filter((m: any) => m?.tebellug_edildi === true) : [];
  const eksikSkorSayisi = tebellugEdilenMaclar.filter((m: any) => m && !m.skor_girildi).length;
  const eksikDetayliSayisi = tebellugEdilenMaclar.filter((m: any) => {
      if (!m || !m.skor_girildi || !detayliRaporGosterilirMi(m.kategori_adi)) return false;
      const parsed = parseDetay(m.tff_rapor_detaylari);
      return !parsed.detayli_kaydedildi;
  }).length;

  const hepsiTebellugEdilmis = gecerliAktifMaclar.length > 0 && gecerliAktifMaclar.every((mac: any) => mac?.tebellug_edildi === true);
  const tebellugBekleyenSayisi = gecerliAktifMaclar.filter((m: any) => m && !m.tebellug_edildi).length;
  const herSeyTamam = buHaftaTamamlananMaclar.length > 0 && gecerliAktifMaclar.length === 0;
  const skorSecenekleri = Array.from({ length: 31 }, (_, i) => String(i));
  const sifreUyariGoster = seciliKomiser?.sifre === '1923';
  const mazeretAcik = isMazeretWindowOpen(aktifSehir);

  // İstatistikler için
  let amatorCount = 0; let profCount = 0; let gelisimCount = 0; let kadinCount = 0;
  const amatorKategoriler: Record<string, any[]> = {};
  const profKategoriler: Record<string, any[]> = {};
  const gelisimKategoriler: Record<string, any[]> = {};
  const kadinKategoriler: Record<string, any[]> = {};

  const maclarForIstatistik = Array.isArray(komiserMaclari) ? komiserMaclari : [];
  maclarForIstatistik.forEach((mac: any) => {
      if (!mac) return;
      const anaKat = getAnaKategori(mac?.kategori_adi);
      const katAdi = formatKategori(mac?.kategori_adi);
      if (anaKat === 'profesyonel') { profCount++; if(!profKategoriler[katAdi]) profKategoriler[katAdi] = []; profKategoriler[katAdi].push(mac); } 
      else if (anaKat === 'gelisim') { gelisimCount++; if(!gelisimKategoriler[katAdi]) gelisimKategoriler[katAdi] = []; gelisimKategoriler[katAdi].push(mac); } 
      else if (anaKat === 'kadin') { kadinCount++; if(!kadinKategoriler[katAdi]) kadinKategoriler[katAdi] = []; kadinKategoriler[katAdi].push(mac); } 
      else { amatorCount++; if(!amatorKategoriler[katAdi]) amatorKategoriler[katAdi] = []; amatorKategoriler[katAdi].push(mac); }
  });

  const siraliAmatorler = Object.entries(amatorKategoriler).sort((a: any, b: any) => b[1].length - a[1].length);
  const siraliProflar = Object.entries(profKategoriler).sort((a: any, b: any) => b[1].length - a[1].length);
  const siraliGelisimler = Object.entries(gelisimKategoriler).sort((a: any, b: any) => b[1].length - a[1].length);
  const siraliKadinlar = Object.entries(kadinKategoriler).sort((a: any, b: any) => b[1].length - a[1].length);

  const macZamaniBul = (mac: any) => {
    if (!mac || !mac.tarih) return 0;
    try {
      const str = String(mac.tarih).trim();
      let y = 0, m = 0, dNum = 0;
      if (str.includes('.')) {
        const p = str.split('.');
        if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
        else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
      } else if (str.includes('/')) {
        const p = str.split('/');
        if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
        else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
      } else if (str.includes('-')) {
        const p = str.split('-');
        if (p.length === 3) {
          if (p[0].trim().length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
          else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
        } else if (p.length === 2) {
          dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
        }
      }
      if (y > 0 && y < 100) y += 2000;
      if (!y || isNaN(y)) return 0;
      let saat = 0, dakika = 0;
      if (mac.saat) {
        const parcaSaat = String(mac.saat).trim().split(':');
        saat = parseInt(parcaSaat[0] || '0', 10) || 0;
        dakika = parseInt(parcaSaat[1] || '0', 10) || 0;
      }
      const d = new Date(y, m, dNum, saat, dakika);
      return isNaN(d.getTime()) ? 0 : d.getTime();
    } catch (e) { return 0; }
  };

  const isSuperAdmin = String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735');
  const guvenliTumMaclar = isSuperAdmin ? (Array.isArray(tumSezonMaclari) ? tumSezonMaclari : []) : (Array.isArray(tumAktifMaclar) ? tumAktifMaclar : []);
  let filtrelenmisMaclar = [...guvenliTumMaclar];
  if (aramaKomiser.trim() !== '') {
    const q = turkceBuyukHarf(aramaKomiser.trim());
    filtrelenmisMaclar = filtrelenmisMaclar.filter((mac: any) => {
      const isim = turkceBuyukHarf((Array.isArray(tumKomiserler) ? tumKomiserler : []).find((k: any) => String(k.komiser_id) === String(mac?.komiser_id))?.ad_soyad || "");
      return isim.includes(q);
    });
  }
  if (aramaSaha.trim() !== '') {
    const q = turkceBuyukHarf(aramaSaha.trim());
    filtrelenmisMaclar = filtrelenmisMaclar.filter((mac: any) => turkceBuyukHarf(mac?.saha || '').includes(q));
  }
  if (aramaTakim.trim() !== '') {
    const q = turkceBuyukHarf(aramaTakim.trim());
    filtrelenmisMaclar = filtrelenmisMaclar.filter((mac: any) =>
      turkceBuyukHarf(mac?.ev_sahibi || '').includes(q) ||
      turkceBuyukHarf(mac?.misafir_takim || '').includes(q) ||
      turkceBuyukHarf(mac?.kategori_adi || '').includes(q)
    );
  }
  if (aramaHakem.trim() !== '') {
    const q = turkceBuyukHarf(aramaHakem.trim());
    filtrelenmisMaclar = filtrelenmisMaclar.filter((mac: any) => {
        if (!mac?.tff_rapor_detaylari) return false;
        const detay = parseDetay(mac.tff_rapor_detaylari);
        const h1 = turkceBuyukHarf(detay.hakem || '');
        const h2 = turkceBuyukHarf(detay.y_hakem_1 || '');
        const h3 = turkceBuyukHarf(detay.y_hakem_2 || '');
        const h4 = turkceBuyukHarf(detay.hakem_4 || '');
        const goz = turkceBuyukHarf(detay.gozlemci || '');
        return h1.includes(q) || h2.includes(q) || h3.includes(q) || h4.includes(q) || goz.includes(q);
    });
  }

  // 🔥 SÜPER ADMİNDE EN SON (EN GÜNCEL) GÖREVDEN İLK MAÇA DOĞRU GERİ GERİ SIRALA 🔥
  filtrelenmisMaclar.sort((a: any, b: any) => {
    const fark = isSuperAdmin ? (macZamaniBul(b) - macZamaniBul(a)) : (macZamaniBul(a) - macZamaniBul(b));
    if (fark !== 0) return fark;
    return Number(b?.id || 0) - Number(a?.id || 0);
  });
  
  const safeKomiserler = Array.isArray(tumKomiserler) ? tumKomiserler : [];
  const siraliKomiserler = [...safeKomiserler].sort((a: any, b: any) => (a.ad_soyad || '').localeCompare(b.ad_soyad || '', 'tr-TR'));
  const siraliSahalar = Array.from(new Set(guvenliTumMaclar.map((m: any) => m?.saha).filter(Boolean))).sort((a: any, b: any) => String(a).localeCompare(String(b), 'tr-TR'));
  const siraliTakimlar = Array.from(new Set([...guvenliTumMaclar.map((m: any) => m?.ev_sahibi), ...guvenliTumMaclar.map((m: any) => m?.misafir_takim)].filter(Boolean))).sort((a: any, b: any) => String(a).localeCompare(String(b), 'tr-TR'));

  const haftaToggle = (haftaNo: number) => { 
      setAcikHaftalar((prev: number[]) => prev.includes(haftaNo) ? prev.filter((h: number) => h !== haftaNo) : [...prev, haftaNo]); 
  }

  // ==========================================
  // DB KONTROLLERİ VE USEEFFECT
  // ==========================================
  useEffect(() => {
    let isMounted = true;
    if (seciliKomiser && globalAktifHaftaNo > 0) {
        const checkZorunluMazeret = async () => {
            const pencereAcik = isMazeretWindowOpen(aktifSehir);
            const hedefHafta = mazeretHedefHaftaHesapla(aktifSehir, globalAktifHaftaNo);

            const { data, error } = await supabase
                .from('mazeretler')
                .select('*')
                .eq('komiser_id', seciliKomiser.komiser_id)
                .gte('hafta_no', hedefHafta)
                .order('hafta_no', { ascending: true });

            if (!isMounted) return;

            const gelecekKayitlar = !error && Array.isArray(data) ? data : [];
            const uzunHaftalar = gelecekKayitlar
                .filter((r: any) => r.detaylar?.mod === 'uzun_sureli')
                .map((r: any) => Number(r.hafta_no));
            setAktifUzunMazeretHaftalari(uzunHaftalar);

            const hedefKayit = gelecekKayitlar.find((r: any) => Number(r.hafta_no) === hedefHafta) || null;

            if (pencereAcik) {
                if (hedefKayit) {
                    setZorunluMazeret(false);
                    setMevcutMazeret(hedefKayit);
                    setMazeretDuzenleModu(false);
                } else {
                    setZorunluMazeret(true);
                    setMevcutMazeret(null);
                    setMazeretDuzenleModu(true);
                }
            } else {
                setZorunluMazeret(false);
                if (hedefKayit) {
                    setMevcutMazeret(hedefKayit);
                    setMazeretDuzenleModu(false);
                } else {
                    setMevcutMazeret(null);
                    setMazeretDuzenleModu(true);
                }
            }
        };
        checkZorunluMazeret();
    }
    return () => { isMounted = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seciliKomiser, globalAktifHaftaNo, aktifSehir, onderMazeretTestAcik]);

  useEffect(() => {
    if (aktifEkran === 'dashboard' && !zorunluMazeret) {
      const okunduMu = localStorage.getItem('izmirSahaRehberOkundu');
      if (okunduMu !== 'true') { setRehberAcik(true); }
    }
  }, [aktifEkran, zorunluMazeret]);

  const rehberiKapatVeKaydet = () => {
    localStorage.setItem('izmirSahaRehberOkundu', 'true');
    setRehberAcik(false);
  };

  const finansBilgileriniGetir = async (kId: string) => {
    try {
      const { data, error } = await supabase.from('komiser_finans').select('*').eq('komiser_id', kId).single();
      if (data && !error) {
        setTcKimlik(data.tc_kimlik || '');
        setBankaAdi(data.banka_adi || '');
        setSubeKodu(data.sube_kodu || '');
        setHesapNo(data.hesap_no || '');
        setIbanNo(data.iban || '');
      }
    } catch (err) { console.error("Finans bilgisi çekilemedi", err); }
  }

  const finansBilgileriniKaydet = async () => {
    if (!seciliKomiser?.komiser_id) return;
    setFinansKaydediliyor(true);
    try {
      const payload = {
        komiser_id: seciliKomiser.komiser_id,
        tc_kimlik: tcKimlik,
        banka_adi: bankaAdi,
        sube_kodu: subeKodu,
        hesap_no: hesapNo,
        iban: ibanNo,
        sehir: aktifSehir // 🔥 İŞTE BODRUM'U KİLİTLEYEN ŞEHİR MÜHRÜ 🔥
      };
      const { error } = await supabase.from('komiser_finans').upsert(payload, { onConflict: 'komiser_id' });
      if (error) throw error;
      alert("✅ Finansal bilgileriniz sisteme güvenle kaydedildi!");
    } catch (err: any) {
      alert("Hata: " + err.message);
    }
    setFinansKaydediliyor(false);
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const kayitliId = localStorage.getItem('izmirKomiserId')
        const kayitliSifre = localStorage.getItem('izmirKomiserSifre')
        
        const kayitliProfUcret = localStorage.getItem('bordro_prof_ucret');
        if(kayitliProfUcret) setProfUcretDurumlari(JSON.parse(kayitliProfUcret));
        
        const kayitliIcMac = localStorage.getItem('bordro_ic_mac');
        if(kayitliIcMac) setIcMacDurumlari(JSON.parse(kayitliIcMac));
        
        const kayitliDisMac = localStorage.getItem('bordro_dis_mac');
        if(kayitliDisMac) setDisMacDurumlari(JSON.parse(kayitliDisMac));

        if (kayitliId && kayitliSifre) { otomatikGirisYap(kayitliId, kayitliSifre) }
      } catch (e) { console.error(e) }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const bankaBilgisiGuncelle = (alan: string, deger: string) => {
      if(alan === 'tc') setTcKimlik(deger);
      if(alan === 'banka') setBankaAdi(deger);
      if(alan === 'sube') setSubeKodu(deger);
      if(alan === 'hesap') setHesapNo(deger);
      if(alan === 'iban') setIbanNo(deger);
  }

  const profUcretGuncelle = (macId: number, deger: string) => {
      const yeniDurum = { ...profUcretDurumlari, [macId]: deger };
      setProfUcretDurumlari(yeniDurum);
      if (typeof window !== 'undefined') localStorage.setItem('bordro_prof_ucret', JSON.stringify(yeniDurum));
  }

  const icMacGuncelle = (ay: string, deger: string) => {
      const yeniDurum = { ...icMacDurumlari, [ay]: deger };
      setIcMacDurumlari(yeniDurum);
      if (typeof window !== 'undefined') localStorage.setItem('bordro_ic_mac', JSON.stringify(yeniDurum));
  }

  
  const disMacGuncelle = (ay: string, deger: string) => {
      const yeniDurum = { ...disMacDurumlari, [ay]: deger };
      setDisMacDurumlari(yeniDurum);
      if (typeof window !== 'undefined') localStorage.setItem('bordro_dis_mac', JSON.stringify(yeniDurum));
  }


  const otomatikGirisYap = async (id: string, sifre: string) => {
    try {
      // 🔥 YENİ BEYİN: Şehri URL'den değil, direkt sicilden bul 🔥
      const { data, error } = await supabase.from('komiserler').select('*').eq('komiser_id', id).single()
      if (data && !error) {
        const dbSifre = data.sifre || '1923'; 
        if (dbSifre === sifre) {
            setAktifSehir(data.sehir || 'izmir');
            localStorage.setItem('aktifSehir', data.sehir || 'izmir');
            setSeciliKomiser(data)
            await komiserDetayGetir(data)
            await finansBilgileriniGetir(data.komiser_id); 
            setAktifEkran('dashboard')
        } else {
            localStorage.removeItem('izmirKomiserId');
            localStorage.removeItem('izmirKomiserSifre');
        }
      } else { 
          localStorage.removeItem('izmirKomiserId');
          localStorage.removeItem('izmirKomiserSifre');
      }
    } catch (err) { console.error(err) }
  }

  const arkaPlanYuklendiRef = React.useRef<string>('');
  const bultenYuklendiRef = React.useRef<string>('');

  // 🔥 1. HAFTA NUMARASI VE TARİH ARALIĞINI SIFIR VERİ TRAFİĞİYLE ANINDA HESAPLA 🔥
  useEffect(() => {
    const enYakinHaftaNo = haftaNoHesapla(Date.now());
    setGlobalAktifHaftaNo(enYakinHaftaNo);
    if (enYakinHaftaNo > 0) {
      const basTarih = new Date('2026-10-16T12:00:00Z');
      basTarih.setUTCDate(basTarih.getUTCDate() + ((enYakinHaftaNo - 1) * 7));
      const bitTarih = new Date(basTarih);
      bitTarih.setUTCDate(basTarih.getUTCDate() + 6);
      try {
        const baslangicFormati = basTarih.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
        const bitisFormati = bitTarih.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
        setHaftaTarihAraligi(`${baslangicFormati} - ${bitisFormati}`);
      } catch (e) { setHaftaTarihAraligi(''); }
    }
  }, []);

  // 🔥 2. TEMEL LİSTELERİ (STATÜ, HAKEM, GÖZLEMCİ) OTURUMDA SADECE 1 KEZ ÇEK 🔥
  useEffect(() => {
    if (aktifEkran === 'giris') {
      arkaPlanYuklendiRef.current = '';
      bultenYuklendiRef.current = '';
      return;
    }
    if (!aktifSehir || aktifSehir === 'genelmerkez') return;
    if (arkaPlanYuklendiRef.current === aktifSehir) return;

    let aktif = true;
    async function temelListeleriHazirla() {
      try {
        const statuCache = typeof window !== 'undefined' ? sessionStorage.getItem('tusom_statuler_v1') : null;
        if (statuCache) {
          if (aktif) setTumStatuler(JSON.parse(statuCache));
        } else {
          const { data: statuData } = await supabase.from('lig_statuleri').select('*');
          if (statuData && aktif) {
            setTumStatuler(statuData);
            if (typeof window !== 'undefined') sessionStorage.setItem('tusom_statuler_v1', JSON.stringify(statuData));
          }
        }

        const { data: hakemData } = await supabase.from('hakemler').select('ad_soyad').eq('sehir', aktifSehir).order('ad_soyad');
        if (hakemData && aktif) { setHakemListesi(hakemData.map((h: any) => h.ad_soyad)); }

        const { data: gozlemciData } = await supabase.from('gozlemciler').select('ad_soyad').eq('sehir', aktifSehir).order('ad_soyad');
        if (gozlemciData && aktif) { setGozlemciListesi(gozlemciData.map((g: any) => g.ad_soyad)); }

        if (aktif) { arkaPlanYuklendiRef.current = aktifSehir; }
      } catch (err: any) { console.error(err); }
    }
    temelListeleriHazirla();
    return () => { aktif = false; };
  }, [aktifEkran, aktifSehir]);

  // 🔥 3. BÜLTEN MAÇLARINI SADECE "BÜLTEN ARAMA" EKRANINA GİRİLİRSE 1 KEZ VE HAFİFLETİLMİŞ ÇEK 🔥
  useEffect(() => {
    if (aktifEkran !== 'bultenArama') return;
    if (!aktifSehir || aktifSehir === 'genelmerkez' || !seciliKomiser) return;

    const bultenAnahtar = `${aktifSehir}_${seciliKomiser.komiser_id}`;
    if (bultenYuklendiRef.current === bultenAnahtar) return;

    let aktif = true;
    async function bultenVerileriniGetir() {
      try {
        const adminMi = String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735');

        let tumMaclarGecici: any[] = []; let sayfa = 0; const limit = 1000; let veriKaldimi = true;
        while (veriKaldimi && aktif) {
          const sorgu = adminMi
            ? supabase.from('musabakalar').select('*')
            : supabase.from('musabakalar').select('id, komiser_id, mac_kodu, kategori_adi, ev_sahibi, misafir_takim, tarih, saat, saha, skor_girildi, ev_sahibi_skor, misafir_skor, mac_durumu');
          const { data, error }: any = await sorgu.eq('sehir', aktifSehir).range(sayfa * limit, (sayfa + 1) * limit - 1);
          if (error) break;
          if (data && Array.isArray(data) && data.length > 0) {
            tumMaclarGecici = [...tumMaclarGecici, ...data];
            if (data.length < limit) veriKaldimi = false; else { sayfa++; await new Promise(res => setTimeout(res, 50)); }
          } else veriKaldimi = false;
        }

        if (tumMaclarGecici.length > 0 && aktif) {
          if (adminMi) setTumSezonMaclari(tumMaclarGecici);
          const enYakinHaftaNo = haftaNoHesapla(Date.now());
          const aktifHaftaMaclari = tumMaclarGecici
            .filter((mac: any) => mac?.tarih && haftaNoHesapla(cumaBul(mac.tarih)) === enYakinHaftaNo)
            .map((mac: any) => {
              if (!adminMi && Array.isArray(komiserMaclari)) {
                const kendiMaci = komiserMaclari.find((km: any) => km.id === mac.id);
                if (kendiMaci) return kendiMaci;
              }
              return mac;
            });
          setTumAktifMaclar(aktifHaftaMaclari || []);
        }

        const { data: komiserlerData } = await supabase.from('komiserler').select('komiser_id, ad_soyad').eq('sehir', aktifSehir);
        if (komiserlerData && aktif) setTumKomiserler(komiserlerData || []);

        if (aktif) { bultenYuklendiRef.current = bultenAnahtar; }
      } catch (err: any) { console.error(err); }
    }
    bultenVerileriniGetir();
    return () => { aktif = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aktifEkran, aktifSehir, seciliKomiser]);

  const updateGun = (key: string, field: string, val: any) => { setGunler((prev: Record<string, any>) => ({ ...prev, [key]: { ...prev[key], [field]: val } })) }

  const girisYap = async (e?: React.FormEvent) => {
    if (e) e.preventDefault() 
    setGirisYukleniyor(true); setGirisHatasi(null);
    
    let girilenSicil = kullaniciIdInput.trim()
    if (!girilenSicil) { setGirisHatasi("Lütfen sicil numaranızı girin."); setGirisYukleniyor(false); return; }
    if (!sifreInput) { setGirisHatasi("Lütfen şifrenizi girin."); setGirisYukleniyor(false); return; }
    
    try {
      // 1. GİZLİ YÖNETİCİ GEÇİDİ (ADMİN KONTROLÜ)
      if (girilenSicil.toLowerCase().startsWith('admin') || girilenSicil.toLowerCase() === 'mankoman') {
        const { data: adminData, error: adminErr } = await supabase.from('adminler').select('*').eq('admin_kodu', girilenSicil.toLowerCase()).single();

        if (adminErr || !adminData || String(adminData.sifre).trim() !== String(sifreInput).trim()) {
            setGirisHatasi("Hatalı yönetici kodu veya şifre girdiniz.");
            setGirisYukleniyor(false);
            return;
        }

        localStorage.setItem('aktifAdminKodu', adminData.admin_kodu);
        localStorage.setItem('aktifAdminSifre', String(adminData.sifre));
        
        // 🔥 İŞTE EKSİK OLAN VE BU APTALLIĞA SEBEP OLAN SATIR BURASI! 🔥
        // Adminin şehrini hafızaya zorla kazıyoruz!
        localStorage.setItem('aktifSehir', adminData.sehir || 'izmir'); 
        
        window.location.href = '/admin';
        return;
      }

      // 2. NORMAL KOMİSER GİRİŞİ KONTROLÜ
      const { data, error } = await supabase.from('komiserler').select('*').eq('komiser_id', girilenSicil).single()
      
      if (error || !data) { 
          setGirisHatasi("Hatalı sicil numarası veya şifre girdiniz."); 
          setGirisYukleniyor(false); 
          return; 
      }

      const komiserSehri = data.sehir || 'izmir';

      // 🔥 YENİ KURAL: ADRES BİR ŞUBEYE AİTSE (İzmir/Kocaeli) YABANCIYI SOKMA!
      // 'genelmerkez' veya 'Uygulama' ise herkes girebilir.
      const domain = typeof window !== 'undefined' ? window.location.hostname : '';
      let kapiSehri = 'genelmerkez';
      if (domain.includes('izmir') || domain.includes('tfskdizmirsube')) kapiSehri = 'izmir';
      else if (domain.includes('kocaeli')) kapiSehri = 'kocaeli';

      if (kapiSehri !== 'genelmerkez' && kapiSehri !== komiserSehri) {
          setGirisHatasi(`Güvenlik İhlali: Sicil numaranız ${kapiSehri.toLocaleUpperCase('tr-TR')} şubesine ait değildir!`);
          setGirisYukleniyor(false);
          return;
      }

      const dbSifre = data?.sifre || '1923'; 
      if (dbSifre !== sifreInput) {
          setGirisHatasi("Hatalı sicil numarası veya şifre girdiniz."); 
          setGirisYukleniyor(false); 
          return;
      }
      
      // GİRİŞ BAŞARILI - KOMİSERİ DOĞRUDAN KENDİ ŞUBESİNE ZİMMETLE
      setAktifSehir(komiserSehri);
      localStorage.setItem('aktifSehir', komiserSehri);
      setSeciliKomiser(data)
      localStorage.setItem('izmirKomiserId', data.komiser_id)
      localStorage.setItem('izmirKomiserSifre', sifreInput)
      await komiserDetayGetir(data)
      await finansBilgileriniGetir(data.komiser_id); 
      setAktifEkran('dashboard') 
    } catch (err) { setGirisHatasi("Bağlantı sorunu oluştu, tekrar deneyin.") } 
    finally { setGirisYukleniyor(false) }
  }

  const enterTusuKontrol = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') girisYap() }

  const sifreDegistirSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const guncelSifre = seciliKomiser?.sifre || '1923';
      if (eskiSifre !== guncelSifre) { alert("Mevcut şifrenizi yanlış girdiniz!"); return; }
      if (yeniSifre.length !== 4 || !/^\d+$/.test(yeniSifre)) { alert("Yeni şifreniz 4 haneli RAKAM olmalıdır!"); return; }
      
      try {
          if (!seciliKomiser?.komiser_id) { alert("Kullanıcı sicil numarası bulunamadı!"); return; }
          const { error } = await supabase.from('komiserler').update({ sifre: yeniSifre }).eq('komiser_id', seciliKomiser.komiser_id);
          if (!error) {
              alert("✅ Şifreniz başarıyla güncellendi!");
              setSeciliKomiser({...seciliKomiser, sifre: yeniSifre});
              localStorage.setItem('izmirKomiserSifre', yeniSifre);
              setSifreDegistirAcik(false);
              setEskiSifre(''); setYeniSifre('');
          } else {
              alert("Şifre güncellenirken bir hata oluştu: " + error.message);
          }
      } catch(err: any) { alert("Bağlantı hatası: " + err.message); }
  }

  const cikisYap = () => {
    setSeciliKomiser(null); setKullaniciIdInput(''); setSifreInput(''); setKomiserMaclari([]);
    setAramaKomiser(''); setAramaSaha(''); setAramaTakim('');
    setAktifEkran('giris'); setArsivAcik(false); setAcikHaftalar([]);
    setAcikStatu(null); setArsivTamEkranMac(null); setTamEkranBordroAy(null); setAcikBordroAy(null);
    setZorunluMazeret(false);
    setMazeretTipi(null); setKompleYokum(false); setGenelMerkez(true); setGenelDeplasman(false); setMazeretNotu('');
    setTcKimlik(''); setBankaAdi(''); setSubeKodu(''); setHesapNo(''); setIbanNo('');
    setGunler({
      cuma: { ...defaultGunDurumu }, cumartesi: { ...defaultGunDurumu }, pazar: { ...defaultGunDurumu },
      pazartesi: { ...defaultGunDurumu }, sali: { ...defaultGunDurumu }, carsamba: { ...defaultGunDurumu }, persembe: { ...defaultGunDurumu }
    }); skorFormunuSifirla(); localStorage.removeItem('izmirKomiserId'); localStorage.removeItem('izmirKomiserSifre');
    // 🔥 ÇIKIŞTA ŞEHRİ SIFIRLA (GENEL MERKEZE DÖN) 🔥
    localStorage.removeItem('aktifSehir');
    setAktifSehir('genelmerkez');
  }

  const komiserDetayGetir = async (komiser: any) => {
    setMacYukleniyor(true)
    try {
      const { data, error } = await supabase.from('musabakalar').select('*').eq('komiser_id', komiser.komiser_id).order('tarih', { ascending: false })
      if (data) setKomiserMaclari(data)
    } catch(e) { console.error(e) }
    setMacYukleniyor(false)
  }

  const PGL_DENETCI_LISTESI = [
    'SERVET KAYA',
    'SELÇUK SEZER',
    'VOLKAN KARACA AKDOĞAN',
    'ALİ DAĞÇEVİREN',
    'FIRAT GAZİLER',
    'SERHAT ÇÖLGEÇEN'
  ];

  const gorevTuruBelirle = (kategori: any, macKodu: any, macKomiserId?: any) => {
    const anaKat = getAnaKategori(kategori);
    const kod = turkceBuyukHarf(macKodu || "");
    const katStr = turkceBuyukHarf(kategori || "");

    const isPglMaci =
        katStr.includes('P.G.L') ||
        katStr.includes('PGL') ||
        katStr.includes('PROFESYONELLİĞE GEÇİŞ') ||
        katStr.includes('BAL') ||
        katStr.includes('BÖLGESEL');

    if (isPglMaci) {
        // Maçın komiserini bul (kendi ekranıysa seciliKomiser, bülten aramaysa tumKomiserler içinden)
        const hedefId = macKomiserId ?? seciliKomiser?.komiser_id;
        let komiserKaydi: any = null;
        if (seciliKomiser && String(seciliKomiser.komiser_id) === String(hedefId)) {
            komiserKaydi = seciliKomiser;
        } else if (Array.isArray(tumKomiserler)) {
            komiserKaydi = tumKomiserler.find((k: any) => String(k.komiser_id) === String(hedefId));
        }

        const isimBuyuk = turkceBuyukHarf(komiserKaydi?.ad_soyad || '').replace(/\s+/g, ' ').trim();
        const denetciMi =
            komiserKaydi?.pgl_denetcisi === true ||
            kod.includes('DENETÇİ') ||
            PGL_DENETCI_LISTESI.some((d) => isimBuyuk.includes(d));

        return denetciMi ? "P.G.L DENETÇİSİ" : "P.G.L SAHA KOMİSERİ";
    }

    if (kod.includes('STAJ')) return "STAJYER / SAHA KOMİSERİ";
    if (anaKat === 'profesyonel') return "SAHA KOMİSERİ";
    if (anaKat === 'gelisim') {
        if (katStr.includes('U17') || katStr.includes('U19') || katStr.includes('PAF')) return "GELİŞİM DENETÇİSİ";
        return "GELİŞİM DENETÇİSİ / SAHA KOMİSERİ";
    }
    return "SAHA KOMİSERİ";
  }

  const tebellugKaydet = async () => {
    if (gecerliAktifMaclar.length === 0) return;
    setTebellugYukleniyor(true);
    const aktifMacIdleri = gecerliAktifMaclar.map((m: any) => m.id);
    const { error } = await supabase.from('musabakalar').update({ tebellug_edildi: true }).in('id', aktifMacIdleri);
    if (!error) { setKomiserMaclari((prev: any[]) => prev.map((m: any) => aktifMacIdleri.includes(m.id) ? { ...m, tebellug_edildi: true } : m)); } 
    else { alert("Görevler onaylanırken bir hata oluştu."); }
    setTebellugYukleniyor(false);
  }

  const uzunSureliMazeretiSonlandir = async () => {
    const hedefHafta = mazeretHedefHaftaHesapla(aktifSehir, globalAktifHaftaNo);
    const onay = window.confirm(
      `🟢 GÖREVE DÖNÜŞ ONAYI\n\n${hedefHafta}. Hafta (${getHaftaTarihAraligi(hedefHafta)}) ve sonrasındaki tüm uzun süreli mazeret kayıtlarınız kaldırılacaktır.\n\nArdından bu hafta için müsaitlik durumunuzu seçebilirsiniz. Onaylıyor musunuz?`
    );
    if (!onay) return;

    setMazeretKaydediliyor(true);
    try {
      const { error } = await supabase
        .from('mazeretler')
        .delete()
        .eq('komiser_id', seciliKomiser?.komiser_id || '')
        .gte('hafta_no', hedefHafta);

      if (!error) {
        setAktifUzunMazeretHaftalari([]);
        setMevcutMazeret(null);
        mazeretiSifirla();
        alert(`✅ Uzun süreli mazeretiniz sonlandırıldı! Şimdi ${hedefHafta}. Hafta için müsaitlik tercihinizi seçip kaydedebilirsiniz.`);
      } else {
        alert('İşlem sırasında hata oluştu: ' + error.message);
      }
    } catch (e) {
      alert('Bağlantı hatası oluştu.');
    } finally {
      setMazeretKaydediliyor(false);
    }
  };

  const mazeretKaydet = async () => {
    if (!mazeretTipi && !kompleYokum) { alert("⚠️ Lütfen size uygun olan seçeneklerden birini işaretleyiniz!"); return; }
    if (mazeretTipi === 'full' && !genelMerkez && !genelDeplasman) { alert("⚠️ Tüm Hafta Müsaitim seçeneğini işaretlediniz ancak Merkez veya Deplasman seçmediniz."); return; }
    if (mazeretTipi === 'secmeli') {
      const aktifGunVarMi = Object.values(gunler).some((g: any) => g.active);
      if (!aktifGunVarMi) { alert("⚠️ Seçmeli müsaitlik dediniz ancak hiçbir gün seçmediniz. Lütfen müsait olduğunuz günleri işaretleyiniz."); return; }
    }

    const hedefHafta = mazeretHedefHaftaHesapla(aktifSehir, globalAktifHaftaNo);
    const kayitSehri = seciliKomiser?.sehir || (aktifSehir === 'genelmerkez' ? 'izmir' : aktifSehir) || 'izmir';

    if (mazeretTipi === 'uzun_sureli') {
      if (uzunMazeretModu === 'hafta_secimli' && seciliUzunHaftalar.filter((h) => h >= hedefHafta).length === 0) {
        alert("⚠️ Lütfen mazeretli olacağınız haftaları listeden işaretleyiniz veya 'İkinci Bir Bildirime Kadar' seçeneğini seçiniz!");
        return;
      }
      if (mazeretNotu.trim().length < 3) {
        alert("⚠️ Uzun süreli mazeret bildirimi için lütfen alt kısımdaki açıklama kutusuna kısaca mazeret sebebinizi (Örn: Ameliyat / İstirahat / Şehir dışı) yazınız.");
        return;
      }

      const sezonSonuHafta = Math.max(hedefHafta + 25, 38);
      const kaydedilecekHaftalar =
        uzunMazeretModu === 'suresiz'
          ? Array.from({ length: sezonSonuHafta - hedefHafta + 1 }, (_, i) => hedefHafta + i)
          : Array.from(new Set(seciliUzunHaftalar.filter((h) => h >= hedefHafta))).sort((a, b) => a - b);

      const minH = kaydedilecekHaftalar[0];
      const maxH = kaydedilecekHaftalar[kaydedilecekHaftalar.length - 1];

      setMazeretKaydediliyor(true);
      try {
        await supabase
          .from('mazeretler')
          .delete()
          .eq('komiser_id', seciliKomiser?.komiser_id || '')
          .gte('hafta_no', hedefHafta);

        const payloadListesi = kaydedilecekHaftalar.map((hNo: number) => ({
          komiser_id: seciliKomiser?.komiser_id || '',
          hafta_no: hNo,
          komple_yok: true,
          aciklama: mazeretNotu.trim(),
          sehir: kayitSehri,
          detaylar: {
            mod: 'uzun_sureli',
            uzunMod: uzunMazeretModu,
            neden: uzunMazeretNedeni,
            seciliHaftalar: uzunMazeretModu === 'hafta_secimli' ? kaydedilecekHaftalar : null,
            baslangicHafta: minH,
            bitisHafta: maxH,
            toplamHafta: kaydedilecekHaftalar.length,
            genelMerkez: null,
            genelDeplasman: null,
            gunler: null
          }
        }));

        const { error } = await supabase.from('mazeretler').insert(payloadListesi);
        if (!error) {
          const hedefKayit = payloadListesi.find((p) => p.hafta_no === hedefHafta) || payloadListesi[0];
          setAktifUzunMazeretHaftalari(kaydedilecekHaftalar);
          setMevcutMazeret(hedefKayit);
          setMazeretDuzenleModu(false);
          setMazeretKaydedildi(true);
          setZorunluMazeret(false);
          setTimeout(() => { setAktifEkran('dashboard'); setMazeretKaydedildi(false); }, 3000);
        } else {
          alert("Sisteme iletilemedi: " + error.message);
        }
      } catch (err) {
        alert("Bağlantı hatası oluştu.");
      } finally {
        setMazeretKaydediliyor(false);
      }
      return;
    }

    // NORMAL HAFTALIK KAYIT (Eğer önceden uzun süreli mazereti varsa ve normal haftalığa döndüyse ileri haftaları da temizle)
    setMazeretKaydediliyor(true);
    const temizGunler = JSON.parse(JSON.stringify(gunler));
    if (kompleYokum || mazeretTipi === 'yok') { Object.keys(temizGunler).forEach((g: string) => { temizGunler[g].active = false; }); } 
    else if (mazeretTipi === 'full') { Object.keys(temizGunler).forEach((g: string) => { temizGunler[g] = { active: true, merkez: genelMerkez, deplasman: genelDeplasman, tumGun: true, baslangic: '09:00', bitis: '22:00' }; }); }

    const payload = {
      komiser_id: seciliKomiser?.komiser_id || '', 
      hafta_no: hedefHafta, 
      komple_yok: kompleYokum || mazeretTipi === 'yok', 
      aciklama: mazeretNotu,
      sehir: kayitSehri,
      detaylar: { mod: mazeretTipi, genelMerkez: mazeretTipi === 'full' ? genelMerkez : null, genelDeplasman: mazeretTipi === 'full' ? genelDeplasman : null, gunler: (mazeretTipi === 'secmeli' || mazeretTipi === 'full') ? temizGunler : null }
    };
    try {
      if (aktifUzunMazeretHaftalari.length > 0 || mevcutMazeret?.detaylar?.mod === 'uzun_sureli') {
        await supabase.from('mazeretler').delete().eq('komiser_id', seciliKomiser?.komiser_id || '').gte('hafta_no', hedefHafta);
        setAktifUzunMazeretHaftalari([]);
      } else {
        await supabase.from('mazeretler').delete().match({ komiser_id: seciliKomiser?.komiser_id || '', hafta_no: hedefHafta });
      }
      const { error } = await supabase.from('mazeretler').insert([payload]);
      if (!error) {
        setMevcutMazeret(payload);
        setMazeretDuzenleModu(false);
        setMazeretKaydedildi(true); 
        setZorunluMazeret(false); 
        setTimeout(() => { setAktifEkran('dashboard'); setMazeretKaydedildi(false); }, 3000); 
      } else { alert("Sisteme iletilemedi: " + error.message); }
    } catch (err) { alert("Bağlantı hatası oluştu."); } 
    finally { setMazeretKaydediliyor(false); }
  }

  const skorFormunuSifirla = () => {
    setEvSkor(''); setMisafirSkor(''); setMacDurumu(''); setOlayDurumu('olaysiz'); setRaporNotu(''); setAcikSkorMacId(null); setRaporDetay(defaultRaporDetay);
    setEkRaporFotolar({});
    setEkRaporDosyalar({}); 
  }

  const raporFormunuAc = (mac: any) => {
    setOnizlemeModu(false);
    if (acikSkorMacId === mac.id) { skorFormunuSifirla(); } 
    else {
      setAcikSkorMacId(mac.id);
      
      const parsedDetay = parseDetay(mac.tff_rapor_detaylari);
      const birlesikDetay = { ...defaultRaporDetay, ...parsedDetay };
      
      if (!birlesikDetay.gelisim_sorular || typeof birlesikDetay.gelisim_sorular !== 'object') birlesikDetay.gelisim_sorular = defaultRaporDetay.gelisim_sorular;
      if (!birlesikDetay.gelisim_fotolar || typeof birlesikDetay.gelisim_fotolar !== 'object') birlesikDetay.gelisim_fotolar = {};
      if (!Array.isArray(birlesikDetay.ek_raporlar)) birlesikDetay.ek_raporlar = [];
      if (!Array.isArray(birlesikDetay.ihrac_ev)) birlesikDetay.ihrac_ev = defaultRaporDetay.ihrac_ev;
      if (!Array.isArray(birlesikDetay.ihrac_mis)) birlesikDetay.ihrac_mis = defaultRaporDetay.ihrac_mis;
      
      const yeniFotolar: Record<string, string> = {};
      
      birlesikDetay.ek_raporlar.forEach((ek: any) => {
          if (ek.foto_url) yeniFotolar[ek.id] = ek.foto_url;
      });

      if (birlesikDetay.gelisim_fotolar) {
          Object.keys(birlesikDetay.gelisim_fotolar).forEach(k => {
              if (birlesikDetay.gelisim_fotolar[k]) yeniFotolar[k] = birlesikDetay.gelisim_fotolar[k];
          });
      }

      const macOnuIhracListesi = Array.isArray(parsedDetay.mac_onu_ihraclar) ? parsedDetay.mac_onu_ihraclar : [];

      // 🔥 Otomatik IFAB cümlesi SADECE 35262735 (Önder Aslan) için üretilir; diğer komiserlerin sadece kendi düz ajanda notu gelir 🔥
      const ihracOtoMetin = isOnderAslan
          ? macOnuIhracListesi.map((item: any) => macOnuIhracCumlesiUret(mac, item)).join('\n')
          : '';

      let baslangicNotu = '';
      if (mac.skor_girildi) {
          baslangicNotu = mac.rapor_notu || birlesikDetay.tff_not || '';
      } else {
          const ajandaNotu = String(parsedDetay.ozel_not || '').trim();
          if (isOnderAslan && ihracOtoMetin && ajandaNotu) {
              baslangicNotu = ajandaNotu.includes(ihracOtoMetin) ? ajandaNotu : `${ihracOtoMetin}\n\n${ajandaNotu}`;
          } else {
              baslangicNotu = (isOnderAslan ? ihracOtoMetin : '') || ajandaNotu;
          }
      }

      if ((!birlesikDetay.tff_not || String(birlesikDetay.tff_not).trim() === '') && baslangicNotu) {
          birlesikDetay.tff_not = baslangicNotu;
      }

      setEkRaporFotolar(yeniFotolar);
      setEkRaporDosyalar({}); 
      setRaporDetay(birlesikDetay); 
      setRaporNotu(baslangicNotu || birlesikDetay.tff_not || '');
      setPilotAsamaTab(mac.skor_girildi && detayliRaporGosterilirMi(mac.kategori_adi) ? 'detayli' : 'hizli');

      if (mac.skor_girildi) {
        setEvSkor(mac.ev_sahibi_skor != null ? String(mac.ev_sahibi_skor) : '');
        setMisafirSkor(mac.misafir_skor != null ? String(mac.misafir_skor) : '');
        setMacDurumu(mac.mac_durumu || ''); 
        setOlayDurumu(mac.olay_durumu || 'olaysiz'); 
      } else { 
        setEvSkor(''); 
        setMisafirSkor(''); 
        setMacDurumu(''); 
        setOlayDurumu(macOnuIhracListesi.length > 0 ? 'teknik_olay' : 'olaysiz'); 
      }
    }
  }

  const handleHizliNotChange = (val: string) => {
      setRaporNotu(val);
      setRaporDetay((prev: any) => ({ ...prev, tff_not: val }));
  };

  const raporDetayGuncelle = (alan: string, deger: any) => { setRaporDetay((prev:any) => ({ ...prev, [alan]: deger })); }
  const gelisimGuncelle = (alan: string, deger: any) => { setRaporDetay((prev:any) => ({ ...prev, gelisim_sorular: { ...prev.gelisim_sorular, [alan]: deger } })); }
  
  const ihracSatirEkle = (takim: 'ev' | 'mis') => {
      const alan = takim === 'ev' ? 'ihrac_ev' : 'ihrac_mis';
      setRaporDetay((prev:any) => {
          const mevcutListe = Array.isArray(prev[alan]) ? prev[alan] : [];
          return { ...prev, [alan]: [...mevcutListe, {forma: '', isim: '', lisans: ''}] };
      });
  }

  const ihracGuncelle = (takim: 'ev' | 'mis', index: number, field: string, value: string) => {
      const alan = takim === 'ev' ? 'ihrac_ev' : 'ihrac_mis';
      setRaporDetay((prev:any) => {
          const mevcutListe = Array.isArray(prev[alan]) ? prev[alan] : [];
          const yeniListe = [...mevcutListe];
          while (yeniListe.length <= index) { yeniListe.push({forma: '', isim: '', lisans: ''}); }
          yeniListe[index] = { ...yeniListe[index], [field]: value };
          return { ...prev, [alan]: yeniListe };
      });
  }

  const ekRaporEkle = () => {
      setRaporDetay((prev:any) => ({ ...prev, ek_raporlar: [...(Array.isArray(prev.ek_raporlar) ? prev.ek_raporlar : []), { id: Date.now(), text: '' }] }));
  }
  
  const ekRaporSil = (id: number) => {
      setRaporDetay((prev:any) => ({ ...prev, ek_raporlar: (Array.isArray(prev.ek_raporlar) ? prev.ek_raporlar : []).filter((r:any) => r.id !== id) }));
      
      const yeniFotolar = {...ekRaporFotolar};
      delete yeniFotolar[id];
      delete yeniFotolar[`${id}_1`];
      delete yeniFotolar[`${id}_2`];
      setEkRaporFotolar(yeniFotolar);

      const yeniDosyalar = {...ekRaporDosyalar};
      delete yeniDosyalar[id];
      delete yeniDosyalar[`${id}_1`];
      delete yeniDosyalar[`${id}_2`];
      setEkRaporDosyalar(yeniDosyalar);
  }
  
  // 🔥 1. MOTOR: HİBRİT FOTOĞRAF VE TEK SAYFA PDF ÇEVİRİCİ 🔥
  const handleFotoYukle = async (id: string | number, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      try {
          if (file.type === 'application/pdf') {
              // @ts-ignore
              const pdfjsLib = await import('pdfjs-dist');
              const pdfVer = pdfjsLib.version || '3.11.174';
              // @ts-ignore
              pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfVer}/pdf.worker.min.js`;

              const arrayBuffer = await file.arrayBuffer();
              // @ts-ignore
              const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
              
              const page = await pdf.getPage(1);
              const viewport = page.getViewport({ scale: 1.5 }); 
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');
              if (!ctx) return; 
              
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              
              // @ts-ignore
              await page.render({ canvasContext: ctx, viewport: viewport }).promise;
              
              const dataUrl = canvas.toDataURL('image/webp', 0.8);
              const arr = dataUrl.split(',');
              const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/webp';
              const bstr = atob(arr[1]);
              let n = bstr.length;
              const u8arr = new Uint8Array(n);
              while(n--){ u8arr[n] = bstr.charCodeAt(n); }
              
              const dosyaIsmi = `pdf_cevrilmis_${id}_${Date.now()}.webp`;
              const dosya = new File([u8arr], dosyaIsmi, {type:mime});

              setEkRaporFotolar((prev: any) => ({ ...prev, [id]: dataUrl }));
              setEkRaporDosyalar((prev: any) => ({ ...prev, [id]: dosya }));
          } else {
              const ayarlar = { maxSizeMB: 0.25, maxWidthOrHeight: 1600, useWebWorker: true, fileType: 'image/webp', initialQuality: 0.8 };
              const sikistirilmisDosya = await imageCompression(file, ayarlar);

              const reader = new FileReader();
              reader.onload = (event) => { 
                  if(event.target?.result) { 
                      setEkRaporFotolar((prev: any) => ({ ...prev, [id]: event.target!.result as string })); 
                      setEkRaporDosyalar((prev: any) => ({ ...prev, [id]: sikistirilmisDosya }));
                  } 
              };
              reader.readAsDataURL(sikistirilmisDosya);
          }
      } catch (error) {
          console.error("Yükleme hatası:", error);
          alert("Dosya işlenirken bir sorun oluştu.");
      }
      e.target.value = ''; 
  };

  // 🔥 2. MOTOR: AKILLI PDF PARÇALAMA (DİJİTAL GİYOTİN) 🔥
  const handleAkilliPdfYukle = async (takim: 'ev' | 'mis', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || file.type !== 'application/pdf') {
          alert("Lütfen sadece PDF dosyası seçiniz!");
          return;
      }
      
      try {
          // @ts-ignore
          const pdfjsLib = await import('pdfjs-dist');
          const pdfVer = pdfjsLib.version || '3.11.174';
          // @ts-ignore
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfVer}/pdf.worker.min.js`;

          const arrayBuffer = await file.arrayBuffer();
          // @ts-ignore
          const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
          
          const islemYap = async (pageNum: number, imgKey: string, bolum: 'tam' | 'ust' | 'alt' = 'tam') => {
              if (pageNum > pdf.numPages) return;
              const page = await pdf.getPage(pageNum);
              const viewport = page.getViewport({ scale: 1.5 }); 
              
              const anaCanvas = document.createElement('canvas');
              const anaCtx = anaCanvas.getContext('2d');
              if (!anaCtx) return; 
              
              anaCanvas.width = viewport.width;
              anaCanvas.height = viewport.height;
              
              // @ts-ignore
              await page.render({ canvasContext: anaCtx, viewport: viewport }).promise;

              const kesikCanvas = document.createElement('canvas');
              const kesikCtx = kesikCanvas.getContext('2d');
              if (!kesikCtx) return;

              kesikCanvas.width = anaCanvas.width;

              if (bolum === 'ust') {
                  // İlk 21 Kişi: %66'ya çekildi ki alttaki "Takım" yazısının kıyısı köşesi gitsin!
                  kesikCanvas.height = anaCanvas.height * 0.66;
                  kesikCtx.drawImage(anaCanvas, 0, 0, anaCanvas.width, anaCanvas.height * 0.66, 0, 0, kesikCanvas.width, kesikCanvas.height);
              } else if (bolum === 'alt') {
                  // Teknik Kadro: %66'dan başlatılıp aşağı doğru alındı
                  kesikCanvas.height = anaCanvas.height * 0.34;
                  kesikCtx.drawImage(anaCanvas, 0, anaCanvas.height * 0.66, anaCanvas.width, anaCanvas.height * 0.34, 0, 0, kesikCanvas.width, kesikCanvas.height);
              } else {
                  kesikCanvas.height = anaCanvas.height;
                  kesikCtx.drawImage(anaCanvas, 0, 0);
              }
              
              const dataUrl = kesikCanvas.toDataURL('image/webp', 0.8);
              const arr = dataUrl.split(',');
              const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/webp';
              const bstr = atob(arr[1]);
              let n = bstr.length;
              const u8arr = new Uint8Array(n);
              while(n--){ u8arr[n] = bstr.charCodeAt(n); }
              
              const dosyaIsmi = bolum === 'ust' ? 'esame_kesik.webp' : (bolum === 'alt' ? 'teknik_kesik.webp' : `pdf_sayfa_${pageNum}.webp`);
              const dosya = new File([u8arr], dosyaIsmi, {type:mime});

              setEkRaporFotolar((prev: any) => ({ ...prev, [imgKey]: dataUrl }));
              setEkRaporDosyalar((prev: any) => ({ ...prev, [imgKey]: dosya }));
          };

          const esameKey = takim === 'ev' ? 'gelisim_ev_esame' : 'gelisim_mis_esame';
          const teknikKey = takim === 'ev' ? 'gelisim_ev_teknik' : 'gelisim_mis_teknik';
          
          if (pdf.numPages >= 2) {
              await islemYap(1, esameKey, 'tam');
              await islemYap(2, teknikKey, 'tam');
          } else {
              await islemYap(1, esameKey, 'ust');
              await islemYap(1, teknikKey, 'alt');
          }
          e.target.value = ''; 
      } catch (error) {
          console.error(error);
          alert("PDF okunurken bir hata oluştu.");
      }
  };

  

  const ekRaporGuncelle = (id: number, text: string) => {
      setRaporDetay((prev: any) => ({ ...prev, ek_raporlar: (Array.isArray(prev.ek_raporlar) ? prev.ek_raporlar : []).map((r: any) => r.id === id ? { ...r, text } : r) }));
  };

  const kartiIndir = async () => {
      const element = document.getElementById('gorev-karti-alani');
      if (element) {
          try {
              const fullWidth = element.scrollWidth;
              const fullHeight = element.scrollHeight;
              const dataURL = await toPng(element, { backgroundColor: '#f1f5f9', pixelRatio: 2, width: fullWidth, height: fullHeight });
              const link = document.createElement('a');
              link.href = dataURL; link.download = `${seciliKomiser?.ad_soyad?.replace(/\s+/g, '_') || 'Komiser'}_Gorev_Karti.png`;
              document.body.appendChild(link); link.click(); document.body.removeChild(link);
          } catch (err) { alert("Görev kartı indirilirken bir sorun oluştu."); }
      }
  };

  const tffTutanakIndir = async (mac: any, prefix: string = 'tff') => {
      const raporTuru = raporTurunuBelirle(mac?.kategori_adi);

      // 🔥 AMATÖR RAPORLAR İÇİN TEK A4 SIĞDIRMA & TAŞARSA BİREBİR İKİZ ÇERÇEVELİ (SAYFA 1/2 - 2/2) MOTORU 🔥
      if (raporTuru === 'amator') {
          try {
              const canliMi = prefix === 'aktif';
              const safeDetay = canliMi ? raporDetay : parseDetay(mac?.tff_rapor_detaylari);
              const hakemModu = getHakemGosterimModu(mac?.kategori_adi);

              const eslesenKomiser = (Array.isArray(tumKomiserler) ? tumKomiserler : []).find(
                  (k: any) => String(k?.komiser_id) === String(mac?.komiser_id)
              );
              const komiserTamIsim = turkceBuyukHarf(
                  String(seciliKomiser?.komiser_id) === String(mac?.komiser_id)
                      ? (seciliKomiser?.ad_soyad || 'KOMİSER')
                      : (eslesenKomiser?.ad_soyad || seciliKomiser?.ad_soyad || 'KOMİSER')
              );
              const komiserIlkIsim = komiserTamIsim.split(' ')[0] || 'KOMİSER';

              const ihracEv = (Array.isArray(safeDetay?.ihrac_ev) ? safeDetay.ihrac_ev : []).filter(
                  (x: any) => x && (String(x.forma || '').trim() || String(x.isim || '').trim() || String(x.lisans || '').trim())
              );
              const ihracMis = (Array.isArray(safeDetay?.ihrac_mis) ? safeDetay.ihrac_mis : []).filter(
                  (x: any) => x && (String(x.forma || '').trim() || String(x.isim || '').trim() || String(x.lisans || '').trim())
              );
              const maxSatir = Math.max(ihracEv.length, ihracMis.length, 2);

              const hakemSatirlari: Array<{ etiket: string; deger: string }> = [
                  { etiket: 'HAKEM', deger: temizHakem(safeDetay?.hakem) || '-' }
              ];
              if (hakemModu !== 'tek_hakem') {
                  hakemSatirlari.push({ etiket: '1.YRD.HAKEM', deger: temizHakem(safeDetay?.y_hakem_1) || '-' });
                  hakemSatirlari.push({ etiket: '2.YRD.HAKEM', deger: temizHakem(safeDetay?.y_hakem_2) || '-' });
              }
              if (hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') {
                  hakemSatirlari.push({ etiket: '4.HAKEM', deger: temizHakem(safeDetay?.hakem_4) || '-' });
              }
              if (hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu' || hakemModu === 'uc_ve_gozlemci') {
                  hakemSatirlari.push({ etiket: 'GÖZLEMCİ', deger: temizHakem(safeDetay?.gozlemci) || '-' });
              }

              const saglikDurum = safeDetay?.saglik === 'var' || safeDetay?.saglik_adi === 'VAR'
                  ? 'VAR'
                  : (safeDetay?.saglik === 'yok' || safeDetay?.saglik_adi === 'YOK' ? 'YOK' : '-');
              const saglikEk = (safeDetay?.saglik === 'var' && safeDetay?.saglik_adi && safeDetay.saglik_adi !== 'VAR')
                  ? ` (${turkceBuyukHarf(safeDetay.saglik_adi)})`
                  : '';

              const guvenlikDurum = safeDetay?.guvenlik === 'var' || safeDetay?.guvenlik_amiri === 'VAR'
                  ? 'VAR'
                  : (safeDetay?.guvenlik === 'yok' || safeDetay?.guvenlik_amiri === 'YOK' ? 'YOK' : '-');
              const guvenlikEk = (safeDetay?.guvenlik === 'var' && safeDetay?.guvenlik_amiri && safeDetay.guvenlik_amiri !== 'VAR')
                  ? ` (${turkceBuyukHarf(safeDetay.guvenlik_amiri)})`
                  : '';

              const hamOlayMetni = (safeDetay?.tff_not && String(safeDetay.tff_not).trim() !== '')
                  ? String(safeDetay.tff_not).trim()
                  : canliMi
                  ? String(raporNotu || mac?.rapor_notu || '').trim()
                  : String(mac?.rapor_notu || '').trim();

              const evSkorDeger = canliMi
                  ? (macDurumu === 'oynandi' ? (evSkor !== '' ? String(evSkor) : '-') : '-')
                  : (mac?.ev_sahibi_skor !== null && mac?.ev_sahibi_skor !== undefined ? String(mac.ev_sahibi_skor) : '-');

              const misSkorDeger = canliMi
                  ? (macDurumu === 'oynandi' ? (misafirSkor !== '' ? String(misafirSkor) : '-') : '-')
                  : (mac?.misafir_skor !== null && mac?.misafir_skor !== undefined ? String(mac.misafir_skor) : '-');

              const ekRaporlar = (Array.isArray(safeDetay?.ek_raporlar) ? safeDetay.ek_raporlar : []).map((ek: any) => ({
                  f1: ekRaporFotolar[`${ek?.id}_1`] || ekRaporFotolar[ek?.id] || ek?.foto_url_1 || ek?.foto_url || '',
                  f2: ekRaporFotolar[`${ek?.id}_2`] || ek?.foto_url_2 || '',
                  text: String(ek?.text || '')
              }));

              const hamSehir = mac?.sehir || seciliKomiser?.sehir || (aktifSehir === 'genelmerkez' ? 'İZMİR' : aktifSehir) || 'İZMİR';

              const pdfData = {
                  logo: AMATOR_MERKEZ_LOGO,
                  sehir: turkceBuyukHarf(hamSehir),
                  macNo: formatMacKodu(mac?.mac_kodu),
                  stad: turkceBuyukHarf(mac?.saha || '-'),
                  kategori: turkceBuyukHarf(mac?.kategori_adi || '-'),
                  evSahibi: turkceBuyukHarf(mac?.ev_sahibi || '-'),
                  misafir: turkceBuyukHarf(mac?.misafir_takim || '-'),
                  evSkor: evSkorDeger,
                  misSkor: misSkorDeger,
                  tarih: guvenliTarih(mac?.tarih),
                  saat: guvenliSaat(mac?.saat),
                  hakemBaslik: hakemModu === 'tek_hakem' ? 'HAKEM' : (hakemModu === 'uc_hakem' ? 'HAKEMLER' : 'HAKEMLER VE GÖZLEMCİ'),
                  hakemSatirlari,
                  saglik: `${saglikDurum}${saglikEk}`,
                  guvenlik: `${guvenlikDurum}${guvenlikEk}`,
                  ihracSatirlar: Array.from({ length: maxSatir }).map((_, idx) => ({
                      evForma: String(ihracEv[idx]?.forma || ''),
                      evIsim: turkceBuyukHarf(ihracEv[idx]?.isim || ''),
                      evLisans: String(ihracEv[idx]?.lisans || ''),
                      misForma: String(ihracMis[idx]?.forma || ''),
                      misIsim: turkceBuyukHarf(ihracMis[idx]?.isim || ''),
                      misLisans: String(ihracMis[idx]?.lisans || '')
                  })),
                  olayMetni: hamOlayMetni || 'Müsabaka olaysız tamamlanmıştır.',
                  raporTarihi: safeDetay?.islem_saati ? new Date(safeDetay.islem_saati).toLocaleDateString('tr-TR') : new Date().toLocaleDateString('tr-TR'),
                  komiserTamIsim,
                  komiserIlkIsim,
                  ekRaporlar
              };

              const printWindow = window.open('', '_blank');
              if (!printWindow) {
                  alert("Lütfen tarayıcınızın 'Açılır Pencere' (Pop-up) engelleyicisini kapatın.");
                  return;
              }

              const safeJson = JSON.stringify(pdfData).replace(/</g, '\\u003c');
              const doc = printWindow.document;
              doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=794, initial-scale=1">
<title>TFF_Raporu_${pdfData.evSahibi}_vs_${pdfData.misafir}</title>
<style>
  @page { size: A4 portrait; margin: 0mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { margin: 0; padding: 0; width: 210mm; background: #ffffff; color: #000000; font-family: Arial, Helvetica, sans-serif; }
  #sayfalar-kapsayici { width: 210mm; margin: 0 auto; background: #ffffff; }
  .a4-sheet {
    width: 210mm;
    height: 293mm;
    padding: 6.5mm 7.5mm 2.5mm 7.5mm;
    background: #ffffff;
    page-break-after: always;
    break-after: page;
    page-break-inside: avoid;
    break-inside: avoid;
    overflow: hidden;
    position: relative;
  }
  .a4-sheet:last-child { page-break-after: auto; break-after: auto; }
  .a4-frame {
    width: 100%;
    height: 100%;
    border: 2.5px solid #0f172a;
    padding: 5mm 6mm;
    display: flex;
    flex-direction: column;
    position: relative;
    background: #ffffff;
  }
  .sayfa-ust-etiket {
    display: none;
    position: absolute;
    top: 4.5mm;
    right: 6mm;
    border: 1.5px solid #000;
    background: #f8fafc;
    padding: 3px 9px;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: 0.08em;
  }
  .tff-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    border-bottom: 3px double #dc2626;
    padding-bottom: 7px;
    margin-bottom: 9px;
    flex-shrink: 0;
  }
  .tff-header img { height: 48px; width: auto; margin-bottom: 3px; }
  .tff-header .tff-mini { font-size: 9px; font-weight: 900; letter-spacing: 0.16em; color: #e30a17; }
  .tff-header h2 { margin: 2px 0 0 0; font-size: 18px; font-weight: 900; letter-spacing: 0.08em; }
  .tff-header h3 { margin: 2px 0 0 0; font-size: 13.5px; font-weight: 800; letter-spacing: 0.04em; }
  .kutu-tablo { width: 100%; border: 1px solid #000; border-collapse: collapse; margin-bottom: 9px; flex-shrink: 0; }
  .kutu-tablo td, .kutu-tablo th { border: 1px dashed #000; padding: 4.5px 7px; font-size: 10.5px; vertical-align: middle; }
  .kutu-tablo .tam-cizgi-sag { border-right: 1px solid #000 !important; }
  .bg-gri { background: #f1f5f9; }
  .ihrac-baslik {
    text-align: center; font-weight: 900; font-size: 12px; letter-spacing: 0.2em;
    border-bottom: 2px solid #000; width: 125px; margin: 0 auto 5px auto; padding-bottom: 2px; flex-shrink: 0;
  }
  .olay-bolumu { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .olay-baslik {
    font-size: 10.5px; font-weight: 800; text-align: center; border-bottom: 1px solid #000;
    padding-bottom: 3px; margin: 0 0 6px 0; letter-spacing: 0.03em; flex-shrink: 0;
  }
  .olay-kutusu {
    flex: 1; min-height: 0; border: 1px solid #475569; border-radius: 4px; padding: 8px 10px;
    font-family: Georgia, "Times New Roman", serif; font-size: 12.2px; line-height: 1.5;
    white-space: pre-wrap; word-break: break-word; overflow: hidden; color: #000;
  }
  .tff-footer {
    margin-top: 8px; padding-top: 6px; border-top: 1px solid #000;
    display: flex; justify-content: space-between; align-items: flex-end; flex-shrink: 0;
  }
  .sayfa-alt-etiket {
    display: none; font-size: 10px; font-weight: 900; letter-spacing: 0.08em;
    border: 1px solid #000; padding: 2px 9px; border-radius: 3px; background: #f8fafc;
  }
  .imza-kutu { text-align: center; min-width: 175px; }
  .imza-el { font-family: "Brush Script MT", "Segoe Script", cursive; font-size: 19px; font-style: italic; color: #1e293b; line-height: 1; margin-bottom: 2px; }
  .imza-ad { font-size: 12px; font-weight: 900; border-bottom: 1px solid #000; padding: 0 10px 2px 10px; }
  .imza-unvan { font-size: 9.5px; font-weight: 800; margin-top: 2px; }
  .ek-foto-grid { display: grid; gap: 10px; margin-bottom: 10px; flex-shrink: 0; }
  .ek-foto-kutu { border: 1px dashed #000; height: 350px; display: flex; align-items: center; justify-content: center; position: relative; background: #f8fafc; padding: 8px; }
  .ek-foto-kutu img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .ek-foto-etiket { position: absolute; top: -7px; left: 8px; background: #fff; border: 1px solid #cbd5e1; font-size: 9px; font-weight: 800; padding: 1px 6px; }
</style>
</head>
<body>
<div id="sayfalar-kapsayici"></div>
<script>
  var D = ${safeJson};
  var NL = String.fromCharCode(10);
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function ustBaslikHtml(altBaslik) {
    return '<div class="sayfa-ust-etiket"></div>' +
      '<div class="tff-header">' +
        '<img src="' + esc(D.logo) + '" crossorigin="anonymous" alt="TFF" />' +
        '<div class="tff-mini">TFF</div>' +
        '<h2>TÜRKİYE FUTBOL FEDERASYONU</h2>' +
        '<h3>' + esc(altBaslik || 'SAHA KOMİSERİ RAPORU') + '</h3>' +
      '</div>';
  }

  function tamMacTabloHtml() {
    return '<table class="kutu-tablo">' +
      '<tr>' +
        '<td colspan="2" class="tam-cizgi-sag" style="width:50%;"><span style="font-size:9.5px;font-weight:800;">MÜSABAKANIN YAPILDIĞI YER:</span> <span style="font-size:16px;font-weight:900;letter-spacing:0.05em;margin-left:4px;">' + esc(D.sehir) + '</span></td>' +
        '<td colspan="2" style="width:50%;"><div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:9.5px;font-weight:800;">MÜSABAKA NO:</span><span style="font-size:12.5px;font-weight:800;">' + esc(D.macNo) + '</span></div></td>' +
      '</tr>' +
      '<tr>' +
        '<td colspan="2" class="tam-cizgi-sag bg-gri" style="text-align:center;font-weight:800;font-size:10.5px;">KARŞILAŞAN KULÜPLER</td>' +
        '<td colspan="2"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span style="font-size:9.5px;font-weight:800;white-space:nowrap;">STAD ADI:</span><span style="font-size:10.5px;font-weight:800;text-align:right;">' + esc(D.stad) + '</span></div></td>' +
      '</tr>' +
      '<tr>' +
        '<td style="width:39%;"><span style="font-size:9px;font-weight:800;display:inline-block;width:48px;">EV SAHİBİ:</span> <span style="font-size:10.5px;font-weight:800;">' + esc(D.evSahibi) + '</span></td>' +
        '<td class="tam-cizgi-sag bg-gri" style="width:11%;text-align:center;"><div style="font-size:8.5px;font-weight:800;">SKOR</div><div style="font-size:15px;font-weight:900;">' + esc(D.evSkor) + '</div></td>' +
        '<td colspan="2"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span style="font-size:9.5px;font-weight:800;">KATEGORİ:</span><span style="font-size:10px;font-weight:800;text-align:right;">' + esc(D.kategori) + '</span></div></td>' +
      '</tr>' +
      '<tr>' +
        '<td rowspan="2"><span style="font-size:9px;font-weight:800;display:inline-block;width:48px;">MİSAFİR:</span> <span style="font-size:10.5px;font-weight:800;">' + esc(D.misafir) + '</span></td>' +
        '<td rowspan="2" class="tam-cizgi-sag bg-gri" style="text-align:center;font-size:15px;font-weight:900;">' + esc(D.misSkor) + '</td>' +
        '<td colspan="2"><div style="display:flex;justify-content:space-between;"><span style="font-size:9.5px;font-weight:800;">TARİH:</span><span style="font-size:10.5px;font-weight:800;">' + esc(D.tarih) + '</span></div></td>' +
      '</tr>' +
      '<tr>' +
        '<td colspan="2"><div style="display:flex;justify-content:space-between;"><span style="font-size:9.5px;font-weight:800;">SAAT:</span><span style="font-size:10.5px;font-weight:800;">' + esc(D.saat) + '</span></div></td>' +
      '</tr>' +
    '</table>';
  }

  function kompaktMacTabloHtml() {
    return '<table class="kutu-tablo">' +
      '<tr class="bg-gri">' +
        '<td class="tam-cizgi-sag" style="width:55%;font-weight:900;font-size:10.5px;">' + esc(D.evSahibi) + ' (' + esc(D.evSkor) + ') - (' + esc(D.misSkor) + ') ' + esc(D.misafir) + '</td>' +
        '<td class="tam-cizgi-sag" style="width:25%;font-weight:800;font-size:10px;text-align:center;">TARİH: ' + esc(D.tarih) + ' ' + esc(D.saat) + '</td>' +
        '<td style="width:20%;font-weight:800;font-size:10px;text-align:center;">NO: ' + esc(D.macNo) + '</td>' +
      '</tr>' +
      '<tr>' +
        '<td class="tam-cizgi-sag" style="font-size:10px;font-weight:800;">STAD: ' + esc(D.stad) + '</td>' +
        '<td colspan="2" style="font-size:10px;font-weight:800;text-align:center;">KATEGORİ: ' + esc(D.kategori) + ' (' + esc(D.sehir) + ')</td>' +
      '</tr>' +
    '</table>';
  }

  function gorevlilerVeIhracHtml() {
    var hRows = D.hakemSatirlari.map(function(h, idx) {
      var borderB = idx < D.hakemSatirlari.length - 1 ? 'border-bottom:1px dashed #000;' : '';
      return '<div style="display:flex;align-items:center;padding:4px 7px;' + borderB + '">' +
        '<span style="font-size:9.5px;font-weight:800;width:82px;flex-shrink:0;">' + esc(h.etiket) + '</span>' +
        '<span style="font-size:11px;font-weight:900;">' + esc(h.deger) + '</span>' +
      '</div>';
    }).join('');

    var iRows = D.ihracSatirlar.map(function(r, idx) {
      var bAlt = idx < D.ihracSatirlar.length - 1 ? 'border-bottom:1px dashed #000;' : '';
      var evFs = r.evForma.length > 3 ? '8px' : '10.5px';
      var misFs = r.misForma.length > 3 ? '8px' : '10.5px';
      return '<div style="display:grid;grid-template-columns:1fr 1fr;min-height:23px;text-align:center;' + bAlt + '">' +
        '<div style="display:grid;grid-template-columns:3fr 6fr 3fr;border-right:1px solid #000;align-items:center;">' +
          '<div style="padding:2.5px 3px;border-right:1px dashed #000;font-weight:900;font-size:' + evFs + ';word-break:break-word;">' + esc(r.evForma) + '</div>' +
          '<div style="padding:2.5px 5px;border-right:1px dashed #000;font-weight:800;font-size:10px;text-align:left;word-break:break-word;">' + esc(r.evIsim) + '</div>' +
          '<div style="padding:2.5px 3px;font-weight:800;font-size:9.5px;word-break:break-all;">' + esc(r.evLisans) + '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:3fr 6fr 3fr;align-items:center;">' +
          '<div style="padding:2.5px 3px;border-right:1px dashed #000;font-weight:900;font-size:' + misFs + ';word-break:break-word;">' + esc(r.misForma) + '</div>' +
          '<div style="padding:2.5px 5px;border-right:1px dashed #000;font-weight:800;font-size:10px;text-align:left;word-break:break-word;">' + esc(r.misIsim) + '</div>' +
          '<div style="padding:2.5px 3px;font-weight:800;font-size:9.5px;word-break:break-all;">' + esc(r.misLisans) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div style="display:grid;grid-template-columns:1fr 1fr;border:1px solid #000;margin-bottom:9px;flex-shrink:0;">' +
      '<div class="bg-gri" style="padding:4px;border-right:1px solid #000;border-bottom:1px dashed #000;text-align:center;font-size:10px;font-weight:800;">' + esc(D.hakemBaslik) + '</div>' +
      '<div class="bg-gri" style="padding:4px;border-bottom:1px dashed #000;text-align:center;font-size:10px;font-weight:800;">MÜSABAKADA GÖREVLİ PERSONELLER</div>' +
      '<div style="border-right:1px solid #000;display:flex;flex-direction:column;justify-content:center;">' + hRows + '</div>' +
      '<div style="display:flex;flex-direction:column;">' +
        '<div style="flex:1;display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-bottom:1px dashed #000;"><span style="font-size:9.5px;font-weight:800;">SAĞLIK MEMURU</span><span style="font-size:11px;font-weight:900;text-align:center;flex:1;">' + esc(D.saglik) + '</span></div>' +
        '<div style="flex:1;display:flex;align-items:center;justify-content:space-between;padding:5px 8px;"><span style="font-size:9.5px;font-weight:800;">GÜVENLİK</span><span style="font-size:11px;font-weight:900;text-align:center;flex:1;">' + esc(D.guvenlik) + '</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="ihrac-baslik">İ H R A Ç L A R</div>' +
    '<div style="border:1px solid #000;margin-bottom:9px;flex-shrink:0;">' +
      '<div class="bg-gri" style="display:grid;grid-template-columns:1fr 1fr;text-align:center;font-size:10.5px;font-weight:800;border-bottom:1px solid #000;">' +
        '<div style="padding:4px;border-right:1px solid #000;">EV SAHİBİ KULÜP</div><div style="padding:4px;">MİSAFİR KULÜP</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;text-align:center;font-size:8.5px;font-weight:800;border-bottom:1px solid #000;background:#f8fafc;">' +
        '<div style="display:grid;grid-template-columns:3fr 6fr 3fr;border-right:1px solid #000;"><div style="padding:3px;border-right:1px dashed #000;">FORMA / GÖREV</div><div style="padding:3px;border-right:1px dashed #000;">ADI SOYADI</div><div style="padding:3px;">LİSANS NO</div></div>' +
        '<div style="display:grid;grid-template-columns:3fr 6fr 3fr;"><div style="padding:3px;border-right:1px dashed #000;">FORMA / GÖREV</div><div style="padding:3px;border-right:1px dashed #000;">ADI SOYADI</div><div style="padding:3px;">LİSANS NO</div></div>' +
      '</div>' +
      iRows +
    '</div>';
  }

  function altImzaHtml() {
    return '<div class="tff-footer">' +
      '<div style="font-size:10.5px;font-weight:800;">Rapor düzenlenme tarihi: <span style="border-bottom:1px dotted #000;padding:0 6px 1px 6px;margin-left:4px;">' + esc(D.raporTarihi) + '</span></div>' +
      '<div class="sayfa-alt-etiket"></div>' +
      '<div class="imza-kutu">' +
        '<div class="imza-el">' + esc(D.komiserIlkIsim) + '</div>' +
        '<div class="imza-ad">' + esc(D.komiserTamIsim) + '</div>' +
        '<div class="imza-unvan">SAHA KOMİSERİ</div>' +
      '</div>' +
    '</div>';
  }

  var kapsayici = document.getElementById('sayfalar-kapsayici');

  function anaSayfaOlustur(sayfaNo) {
    var sheet = document.createElement('div');
    sheet.className = 'a4-sheet';
    var ilkMi = sayfaNo === 1;
    sheet.innerHTML =
      '<div class="a4-frame">' +
        ustBaslikHtml('SAHA KOMİSERİ RAPORU') +
        (ilkMi ? tamMacTabloHtml() + gorevlilerVeIhracHtml() : kompaktMacTabloHtml()) +
        '<div class="olay-bolumu">' +
          '<h4 class="olay-baslik">' + (ilkMi ? 'SEYİRCİ TAŞKINLIKLARI, YÖNETİCİ VE FUTBOLCULARIN HAREKET VE TUTUMLARI' : 'SEYİRCİ TAŞKINLIKLARI, YÖNETİCİ VE FUTBOLCULARIN HAREKET VE TUTUMLARI (DEVAMI - SAYFA ' + sayfaNo + ')') + '</h4>' +
          '<div class="olay-kutusu"></div>' +
        '</div>' +
        altImzaHtml() +
      '</div>';
    kapsayici.appendChild(sheet);
    return sheet.querySelector('.olay-kutusu');
  }

  function sayfalariKur() {
    kapsayici.innerHTML = '';
    var kutu1 = anaSayfaOlustur(1);
    var kalan = String(D.olayMetni || '').trim() || 'Müsabaka olaysız tamamlanmıştır.';
    kutu1.textContent = kalan;

    if (!(kutu1.clientHeight >= 55 && kutu1.scrollHeight <= kutu1.clientHeight + 2)) {
      var aktifKutu = kutu1;
      var sNo = 1;
      while (kalan.length > 0 && sNo < 15) {
        aktifKutu.textContent = kalan;
        if (aktifKutu.clientHeight >= 55 && aktifKutu.scrollHeight <= aktifKutu.clientHeight + 2) {
          break;
        }
        var devamNotu = NL + NL + "↳ (Raporun devamı Sayfa " + (sNo + 1) + "'dedir...)";
        var alt = 0, ust = kalan.length, enIyi = 0;
        if (aktifKutu.clientHeight >= 75) {
          while (alt <= ust) {
            var orta = Math.floor((alt + ust) / 2);
            aktifKutu.textContent = kalan.slice(0, orta) + devamNotu;
            if (aktifKutu.scrollHeight <= aktifKutu.clientHeight + 1) {
              enIyi = orta;
              alt = orta + 1;
            } else {
              ust = orta - 1;
            }
          }
        }
        if (enIyi === 0) {
          aktifKutu.textContent = "↳ (Olay anlatımı Sayfa " + (sNo + 1) + "'dedir...)";
        } else {
          var kesim = enIyi;
          var sonBosluk = Math.max(kalan.lastIndexOf(' ', enIyi), kalan.lastIndexOf(NL, enIyi));
          if (sonBosluk > enIyi * 0.55) kesim = sonBosluk;
          aktifKutu.textContent = kalan.slice(0, kesim).replace(/\\s+$/g, '') + devamNotu;
          kalan = kalan.slice(kesim).replace(/^\\s+/g, '');
        }
        if (kalan.length > 0) {
          sNo++;
          aktifKutu = anaSayfaOlustur(sNo);
        }
      }
    }

    if (Array.isArray(D.ekRaporlar) && D.ekRaporlar.length > 0) {
      D.ekRaporlar.forEach(function(ek, idx) {
        var sheet = document.createElement('div');
        sheet.className = 'a4-sheet';
        var ikiFoto = Boolean(ek.f1 && ek.f2);
        var fotoHtml = '';
        if (ek.f1 || ek.f2) {
          fotoHtml = '<div class="ek-foto-grid" style="grid-template-columns:' + (ikiFoto ? '1fr 1fr' : '1fr') + ';">' +
            (ek.f1 ? '<div class="ek-foto-kutu"><span class="ek-foto-etiket">1. FOTOĞRAFLI KANIT</span><img src="' + esc(ek.f1) + '" crossorigin="anonymous" /></div>' : '') +
            (ek.f2 ? '<div class="ek-foto-kutu"><span class="ek-foto-etiket">2. FOTOĞRAFLI KANIT</span><img src="' + esc(ek.f2) + '" crossorigin="anonymous" /></div>' : '') +
          '</div>';
        }
        sheet.innerHTML =
          '<div class="a4-frame">' +
            ustBaslikHtml('SAHA KOMİSERİ EK RAPOR (EK-' + (idx + 1) + ')') +
            kompaktMacTabloHtml() +
            fotoHtml +
            '<div class="olay-bolumu">' +
              '<h4 class="olay-baslik">OLAY DETAYI VE EK AÇIKLAMA</h4>' +
              '<div class="olay-kutusu"></div>' +
            '</div>' +
            altImzaHtml() +
          '</div>';
        kapsayici.appendChild(sheet);
        sheet.querySelector('.olay-kutusu').textContent = ek.text || '';
      });
    }

    var tumSayfalar = kapsayici.querySelectorAll('.a4-sheet');
    if (tumSayfalar.length > 1) {
      tumSayfalar.forEach(function(sh, i) {
        var etiketMetni = 'SAYFA ' + (i + 1) + ' / ' + tumSayfalar.length;
        var ustEt = sh.querySelector('.sayfa-ust-etiket');
        var altEt = sh.querySelector('.sayfa-alt-etiket');
        if (ustEt) { ustEt.textContent = etiketMetni; ustEt.style.display = 'block'; }
        if (altEt) { altEt.textContent = etiketMetni; altEt.style.display = 'block'; }
      });
    }
  }

  sayfalariKur();
  window.onload = function() {
    setTimeout(function() {
      window.print();
      window.close();
    }, 500);
  };
</script>
</body>
</html>`);
              doc.close();
              return;
          } catch (err) {
              alert("Resmi Tutanak PDF ekranı hazırlanırken bir sorun oluştu.");
              return;
          }
      }

      // GELİŞİM VE KADIN LİGLERİ ÇOK SAYFALI RAPOR AKIŞI
      const element = document.getElementById(`${prefix}-form-${mac.id}`);
      if (!element) {
          alert("Rapor ekranda bulunamadı. Lütfen sayfayı yenileyip tekrar deneyin.");
          return;
      }

      try {
          const clone = element.cloneNode(true) as HTMLElement;
          clone.classList.remove('flex', 'flex-col', 'gap-6');
          clone.style.display = 'block';
          clone.style.height = 'auto';
          clone.style.overflow = 'visible';

          clone.querySelectorAll('.tff-no-print').forEach((el) => el.remove());

          clone.querySelectorAll('.bolunmez, .print-page').forEach((box: any) => {
              box.classList.remove('bolunmez', 'h-[1100px]', 'flex', 'flex-col', 'overflow-hidden');
              box.style.display = 'block';
              box.style.height = 'auto';
              box.style.maxHeight = 'none';
              box.style.overflow = 'visible';
              box.style.pageBreakInside = 'auto';
              box.style.breakInside = 'auto';
          });

          const origTextareas = element.querySelectorAll('textarea');
          const cloneTextareas = clone.querySelectorAll('textarea');
          cloneTextareas.forEach((ta, i) => {
              const gercekMetin = (origTextareas[i] as HTMLTextAreaElement)?.value || mac?.rapor_notu || '';
              const div = document.createElement('div');
              div.className = 'olay-metni-print';
              div.textContent = gercekMetin;
              ta.parentNode?.replaceChild(div, ta);
          });

          const origSelects = element.querySelectorAll('select');
          const cloneSelects = clone.querySelectorAll('select');
          cloneSelects.forEach((sel, i) => {
              const origSel = origSelects[i] as HTMLSelectElement;
              const seciliText = origSel?.selectedOptions?.[0]?.text || origSel?.value || '';
              const span = document.createElement('span');
              span.style.fontWeight = '900';
              span.style.display = 'block';
              span.style.textAlign = 'center';
              span.textContent = seciliText.includes('--') ? '' : seciliText;
              sel.parentNode?.replaceChild(span, sel);
          });

          const origInputs = element.querySelectorAll('input');
          const cloneInputs = clone.querySelectorAll('input');
          cloneInputs.forEach((inp, i) => {
              const origInp = origInputs[i] as HTMLInputElement;
              if (origInp?.type === 'file' || origInp?.type === 'radio' || origInp?.type === 'checkbox') return;
              const span = document.createElement('span');
              span.style.fontWeight = '700';
              span.textContent = origInp?.value || '';
              inp.parentNode?.replaceChild(span, inp);
          });

          const printWindow = window.open('', '_blank');
          if (!printWindow) {
              alert("Lütfen tarayıcınızın 'Açılır Pencere' (Pop-up) engelleyicisini kapatın.");
              return;
          }

          const doc = printWindow.document;
          doc.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>TFF_Raporu_${turkceBuyukHarf(mac.ev_sahibi)}_vs_${turkceBuyukHarf(mac.misafir_takim)}</title>
            <meta charset="utf-8">
            <meta name="viewport" content="width=794, initial-scale=1">
            <script src="https://cdn.tailwindcss.com"></script>
            <style>
                @page { margin: 8mm; size: A4 portrait; }
                @media print {
                    html, body {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        background-color: #ffffff !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        height: auto !important;
                        overflow: visible !important;
                    }
                    .tff-no-print { display: none !important; }
                    .mobile-zoom {
                        zoom: 1 !important;
                        transform: none !important;
                        min-width: 0 !important;
                        width: 100% !important;
                        border: none !important;
                        padding: 0 !important;
                        display: block !important;
                    }
                    .page-break-before-always {
                        page-break-before: always !important;
                        break-before: page !important;
                        margin-top: 0 !important;
                    }
                }
                body { font-family: Arial, sans-serif; background: #ffffff; color: #000000; }
                .border-black { border-color: #000000 !important; }
                .olay-metni-print {
                    white-space: pre-wrap !important;
                    word-break: break-word !important;
                    overflow-wrap: anywhere !important;
                    font-family: Georgia, "Times New Roman", serif;
                    font-size: 13px;
                    line-height: 1.6;
                    padding: 10px 12px;
                    border: 1px solid #334155;
                    border-radius: 4px;
                    min-height: 140px;
                    height: auto !important;
                    overflow: visible !important;
                    display: block !important;
                }
            </style>
        </head>
        <body>
            <div style="width: 100%; max-width: 780px; margin: 0 auto; background: white; display: block;">
                ${clone.outerHTML}
            </div>
            <script>
                window.onload = function() {
                    setTimeout(function() { window.print(); window.close(); }, 900);
                };
            </script>
        </body>
        </html>
    `);
          doc.close();
      } catch (err) {
          alert("Resmi Tutanak PDF ekranı hazırlanırken bir sorun oluştu.");
      }
  };

  const bordroIndirYazdir = () => {
      const element = document.getElementById(`bordro-print-area`);
      if (!element) {
          alert("Bordro ekranda bulunamadı. Lütfen sayfayı yenileyip tekrar deneyin.");
          return;
      }

      try {
          const printWindow = window.open('', '_blank');
          if (!printWindow) {
              alert("Lütfen tarayıcınızın 'Açılır Pencere' (Pop-up) engelleyicisini kapatın.");
              return;
          }

          const reportHtml = element.outerHTML;
          const doc = printWindow.document;

          doc.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Bordro_${seciliKomiser?.ad_soyad}_${tamEkranBordroAy}</title>
            <meta charset="utf-8">
            <script src="https://cdn.tailwindcss.com"></script>
            <style>
                @media print {
                    @page { margin: 8mm; size: A4 portrait; }
                    body { 
                        -webkit-print-color-adjust: exact !important; 
                        print-color-adjust: exact !important; 
                        background-color: white !important; 
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    .tff-no-print { display: none !important; }
                    .mobile-zoom { 
                        zoom: 0.90 !important; 
                        transform: none !important; 
                    } 
                    select { display: none !important; }
                    .print\\:block { display: block !important; }
                }
                body { font-family: Arial, sans-serif; background: #ffffff; color: #000000; }
                .border-black { border-color: #000000 !important; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border: 1px solid black; padding: 4px; }
            </style>
        </head>
        <body>
            <div style="width: 100%; max-width: 800px; margin: 0 auto; background: white;">
                ${reportHtml}
            </div>
            <script>
                setTimeout(function() {
                    window.print();
                    window.close();
                }, 1000);
            </script>
        </body>
        </html>
    `);
          doc.close();
      } catch (err) {
          alert("PDF/Yazdır ekranı hazırlanırken bir sorun oluştu.");
      }
  };

        const yeniHakemleriKaydet = async (detaylar: any) => {

            const hedefSehir = seciliKomiser?.sehir || aktifSehir || 'izmir';

            const girilenHakemler = Array.from(

                new Set(

                    [detaylar.hakem, detaylar.y_hakem_1, detaylar.y_hakem_2, detaylar.hakem_4]

                        .map((h: any) => temizHakem(h))

                        .filter((h: string) => h.length > 2 && h !== 'YENI_KAYIT' && !h.includes('SEÇ') && !h.includes('YAZ'))

                )

            );



            for (const ad of girilenHakemler) {

                const sonuc = await veritabaninaKisiEkle('hakemler', ad, hedefSehir);

                if (sonuc.isim) {

                    setHakemListesi((prev: string[]) => {

                        if (prev.some((x: string) => aramaNormalize(x) === aramaNormalize(sonuc.isim))) return prev;

                        return [...prev, sonuc.isim].sort((a: string, b: string) => a.localeCompare(b, 'tr-TR'));

                    });

                }

            }

        };



        const yeniGozlemciyiKaydet = async (detaylar: any) => {

            const hedefSehir = seciliKomiser?.sehir || aktifSehir || 'izmir';

            const girilenGozlemci = temizHakem(detaylar.gozlemci);

            if (girilenGozlemci.length > 2 && girilenGozlemci !== 'YENI_KAYIT' && !girilenGozlemci.includes('SEÇ') && !girilenGozlemci.includes('YAZ')) {

                const sonuc = await veritabaninaKisiEkle('gozlemciler', girilenGozlemci, hedefSehir);

                if (sonuc.isim) {

                    setGozlemciListesi((prev: string[]) => {

                        if (prev.some((x: string) => aramaNormalize(x) === aramaNormalize(sonuc.isim))) return prev;

                        return [...prev, sonuc.isim].sort((a: string, b: string) => a.localeCompare(b, 'tr-TR'));

                    });

                }

            }

        };

               // 🔥 SİSTEMİN KALBİ (VE YENİ KIRMIZI ÇİZGİLER - GÜVENLİK DUVARI) 🔥
        const skorRaporunuGonder = async (macId: number, kayitTuru: 'hizli' | 'detayli') => {
            const islemYapilanMac = komiserMaclari.find((m: any) => m.id === macId);
            if (!islemYapilanMac) return;

            if (macDurumu === '') {
                alert("⚠️ DİKKAT: Lütfen önce Müsabaka Durumunu (Tamamlandı / Yarıda Kaldı vb.) seçiniz!");
                return;
            }

            const lowerNot = raporNotu.toLocaleLowerCase('tr-TR');
            const olayYaridaMi = lowerNot.includes('tatil') || lowerNot.includes('yarıda kaldı') || lowerNot.includes('yarida kaldi') || lowerNot.includes('tamamlanamadı') || lowerNot.includes('oynanmadı');

            if (olayYaridaMi && macDurumu === 'oynandi') {
                alert("🚨 DİKKAT: Raporunuzda maçın tatil edildiğini veya oynanmadığını belirttiniz!\n\nMüsabaka durumunu 'Müsabaka Tamamlandı' olarak seçemezsiniz.");
                return;
            }

            if (macDurumu === 'oynandi' && (evSkor === '' || misafirSkor === '')) { alert("⚠️ Lütfen maçın skorunu giriniz."); return; }
            if ((olayDurumu === 'teknik_olay' || olayDurumu === 'emniyetlik_olay') && raporNotu.trim() === '') { alert("⚠️ Olaylı bir maç bildirdiniz. Lütfen detaylıca durumu yazınız."); return; }

            if (kayitTuru === 'detayli') {
                // 🔥 AMATÖR + GELİŞİM + KADINLAR KESİN HAKEM & GÖREVLİ GÜVENLİK DUVARI 🔥
                const eksikler = detayliRaporHakemEksikleriBul(islemYapilanMac.kategori_adi, raporDetay);

                if (eksikler.length > 0) {
                    alert("⛔ DİKKAT! HAKEM BİLGİLERİ EKSİK OLDUĞU İÇİN RAPOR GÖNDERİLEMEZ.\n\nAşağıdaki alanları eksiksiz doldurmanız zorunludur:\n\n" + eksikler.map(e => "❌ " + e).join("\n"));
                    return;
                }

                // 4. GELİŞİM LİGİ ÖZEL KESİN ZORUNLULUKLAR
                if (raporTurunuBelirle(islemYapilanMac.kategori_adi) === 'gelisim') {
                    const gs = raporDetay.gelisim_sorular || {};
                    const zorunluSorular = [
                        'ambulans', 'doktor', 'anons', 'sedyeci',
                        'soyunma_odasi', 'oyun_alani', 'kale_aglari', 'saha_cizgileri',
                        'kose_gonderleri', 'teknik_alan', 'yedek_kulubeleri', 'skor_tabelasi',
                        'oyuncu_degistirme', 'isim_listeleri', 'forma_setleri', 'wc_hijyen',
                        'soyunma_odasi_kisitlama', 'misafir_tribun_yer'
                    ];

                    for (let soru of zorunluSorular) {
                        if (gs[soru] === null || gs[soru] === undefined) {
                            alert("🚨 KESİN KURAL: TFF Raporundaki Organizasyon, Teknik Hususlar ve Güvenlik Konuları bölümlerindeki (Evet / Hayır) kutucuklarının tamamını eksiksiz doldurmak zorundasınız!");
                            return;
                        }
                    }

                    const evEsame = ekRaporDosyalar['gelisim_ev_esame'] || ekRaporFotolar['gelisim_ev_esame'];
                    const evTeknik = ekRaporDosyalar['gelisim_ev_teknik'] || ekRaporFotolar['gelisim_ev_teknik'];
                    const misEsame = ekRaporDosyalar['gelisim_mis_esame'] || ekRaporFotolar['gelisim_mis_esame'];
                    const misTeknik = ekRaporDosyalar['gelisim_mis_teknik'] || ekRaporFotolar['gelisim_mis_teknik'];

                    if (!evEsame) { alert("🚨 Ev Sahibi Kulüp Esame Listesi fotoğrafı yüklemek ZORUNLUDUR!"); return; }
                    if (!evTeknik) { alert("🚨 Ev Sahibi Kulüp Teknik Kadro Listesi fotoğrafı yüklemek ZORUNLUDUR!"); return; }
                    if (!misEsame) { alert("🚨 Misafir Kulüp Esame Listesi fotoğrafı yüklemek ZORUNLUDUR!"); return; }
                    if (!misTeknik) { alert("🚨 Misafir Kulüp Teknik Kadro Listesi fotoğrafı yüklemek ZORUNLUDUR!"); return; }
                }
            }

            const animBaslangicZamani = Date.now();
            setSkorKaydediliyor(true);
            setGonderimAnimasyon({
                aktif: true,
                asama: 'yukleniyor',
                kayitTuru,
                evSahibi: turkceBuyukHarf(islemYapilanMac.ev_sahibi || '-'),
                misafir: turkceBuyukHarf(islemYapilanMac.misafir_takim || '-'),
                skorMetni:
                    macDurumu === 'oynandi' && evSkor !== '' && misafirSkor !== ''
                        ? `SKOR: ${evSkor} - ${misafirSkor}`
                        : 'DURUM BİLDİRİMİ',
                baslik:
                    kayitTuru === 'detayli'
                        ? 'RAPORUNUZ YÖNETİME GÖNDERİLİYOR...'
                        : 'HIZLI SKOR GÖNDERİLİYOR...',
                altMesaj: ''
            });
            let kaydedilecekDetay = { ...raporDetay };
            kaydedilecekDetay.hakem = temizHakem(kaydedilecekDetay.hakem);
            kaydedilecekDetay.y_hakem_1 = temizHakem(kaydedilecekDetay.y_hakem_1);
            kaydedilecekDetay.y_hakem_2 = temizHakem(kaydedilecekDetay.y_hakem_2);
            kaydedilecekDetay.hakem_4 = temizHakem(kaydedilecekDetay.hakem_4);
            kaydedilecekDetay.gozlemci = temizHakem(kaydedilecekDetay.gozlemci);

            const mevcutDetay = parseDetay(islemYapilanMac.tff_rapor_detaylari);
            kaydedilecekDetay.islem_saati = mevcutDetay.islem_saati || Date.now();

            // 🔥 YENİ: ZAMAN DAMGALARI (HIZLI VE DETAYLI) 🔥
            if (kayitTuru === 'hizli') {
                kaydedilecekDetay.hizli_skor_saati = Date.now();
                kaydedilecekDetay.detayli_rapor_saati = mevcutDetay.detayli_rapor_saati || null;
            } else {
                kaydedilecekDetay.detayli_rapor_saati = Date.now();
                kaydedilecekDetay.hizli_skor_saati = mevcutDetay.hizli_skor_saati || mevcutDetay.islem_saati || Date.now();
            }

            if (kayitTuru === 'detayli') {
                kaydedilecekDetay.detayli_kaydedildi = true;

                const guncelEkRaporlar = [...(kaydedilecekDetay.ek_raporlar || [])];
                const yeniGelisimFotolar = { ...(kaydedilecekDetay.gelisim_fotolar || {}) };

                for (const key of Object.keys(ekRaporDosyalar)) {
                    const dosya = ekRaporDosyalar[key];
                    if (dosya) {
                        const dosyaUzantisi = dosya.name.split('.').pop() || 'jpg';
                        const fileName = `mac_${macId}_foto_${key}_${Date.now()}.${dosyaUzantisi}`;

                        const { data, error } = await supabase.storage.from('rapor_resimleri').upload(fileName, dosya, {
                            cacheControl: '31536000', upsert: false
                        });

                        if (!error && data) {
                            const { data: publicUrlData } = supabase.storage.from('rapor_resimleri').getPublicUrl(fileName);
                            const publicUrl = publicUrlData.publicUrl;

                            if (key.startsWith('gelisim_')) { yeniGelisimFotolar[key] = publicUrl; }
                                else {
                                    let baseId = key;
                                    let isFoto2 = false;
                                    if (key.endsWith('_1')) { baseId = key.replace('_1', ''); }
                                    else if (key.endsWith('_2')) { baseId = key.replace('_2', ''); isFoto2 = true; }
                                    
                                    const idx = guncelEkRaporlar.findIndex((r: any) => String(r.id) === String(baseId));
                                    if (idx !== -1) { 
                                        if (isFoto2) { guncelEkRaporlar[idx].foto_url_2 = publicUrl; }
                                        else { guncelEkRaporlar[idx].foto_url = publicUrl; }
                                    }
                                }
                        }
                    }
                }

                kaydedilecekDetay.ek_raporlar = guncelEkRaporlar;
                kaydedilecekDetay.gelisim_fotolar = yeniGelisimFotolar;

                await yeniHakemleriKaydet(kaydedilecekDetay);
                await yeniGozlemciyiKaydet(kaydedilecekDetay);
            } else {
                kaydedilecekDetay.detayli_kaydedildi = Boolean(raporDetay.detayli_kaydedildi || mevcutDetay.detayli_kaydedildi);
            }

            // ⛔ KESİN DİSİPLİN DUVARI: İhraç tablosu doluysa veya metinde ihraç/2. sarı/kırmızı kart geçiyorsa ASLA "olaysiz" kaydedilemez!
            const disiplinVar = rapordaDisiplinUnsuruVarMi(kaydedilecekDetay, raporNotu);
            const nihaiOlayDurumu = (olayDurumu === 'olaysiz' && disiplinVar) ? 'teknik_olay' : olayDurumu;
            if (nihaiOlayDurumu !== olayDurumu) {
                setOlayDurumu(nihaiOlayDurumu);
            }

            const guncellenecekVeri = {
                ev_sahibi_skor: (macDurumu === 'takimlar_cikmadi' || macDurumu === 'oynanmadi' || evSkor === '') ? null : Number(evSkor),
                misafir_skor: (macDurumu === 'takimlar_cikmadi' || macDurumu === 'oynanmadi' || misafirSkor === '') ? null : Number(misafirSkor),
                mac_durumu: macDurumu, olay_durumu: nihaiOlayDurumu, rapor_notu: raporNotu, skor_girildi: true, tff_rapor_detaylari: kaydedilecekDetay
            };

            try {
                const { error } = await supabase.from('musabakalar').update(guncellenecekVeri).eq('id', macId);
                if (!error) {
                    // Veritabanı milisaniyede bitse bile 0 -> 99 sayacının 3 saniye akmasını tamamla
                    const gecenSure = Date.now() - animBaslangicZamani;
                    const kalanSure = Math.max(0, 2900 - gecenSure);
                    if (kalanSure > 0) {
                        await new Promise((resolve) => setTimeout(resolve, kalanSure));
                    }

                    const oncedenDetayliVar = Boolean(parseDetay(islemYapilanMac.tff_rapor_detaylari)?.detayli_kaydedildi);
                    const oncedenSkorVar = Boolean(islemYapilanMac.skor_girildi);
                    const guncelMacObjesi = { ...islemYapilanMac, ...guncellenecekVeri };
                    const gorevBitti = gorevTamamlandiMi(guncelMacObjesi);
                    setKomiserMaclari((prev: any[]) => prev.map((m: any) => m.id === macId ? guncelMacObjesi : m));

                    // WhatsApp resmi grup formatını güncel skor ve durumla hazırla
                    const wpLig = turkceBuyukHarf(guncelMacObjesi.kategori_adi);
                    const wpSaat = guvenliSaat(guncelMacObjesi.saat);
                    const wpSaha = turkceBuyukHarf(guncelMacObjesi.saha);
                    const wpEvSkor = (guncelMacObjesi.mac_durumu === 'oynandi' && guncelMacObjesi.ev_sahibi_skor !== null) ? guncelMacObjesi.ev_sahibi_skor : '-';
                    const wpMisSkor = (guncelMacObjesi.mac_durumu === 'oynandi' && guncelMacObjesi.misafir_skor !== null) ? guncelMacObjesi.misafir_skor : '-';
                    const wpEvTakim = turkceBuyukHarf(guncelMacObjesi.ev_sahibi);
                    const wpMisTakim = turkceBuyukHarf(guncelMacObjesi.misafir_takim);
                    let wpDurumNotu = 'MÜSABAKA SONUCU';
                    if (guncelMacObjesi.mac_durumu === 'iptal_edildi') wpDurumNotu = 'MÜSABAKA İPTAL EDİLMİŞTİR.';
                    else if (guncelMacObjesi.mac_durumu === 'oynanmadi') wpDurumNotu = 'MÜSABAKA OYNANMAMIŞTIR.';
                    else if (guncelMacObjesi.mac_durumu === 'yarida_kaldi') wpDurumNotu = 'MÜSABAKA YARIDA KALMIŞTIR / TATİL EDİLMİŞTİR.';
                    else if (guncelMacObjesi.mac_durumu === 'takimlar_cikmadi') wpDurumNotu = 'TAKIM(LAR) SAHAYA ÇIKMAMIŞTIR.';
                    const hazirWhatsappMetni = `${wpLig}\nSaat: ${wpSaat}\nSaha: ${wpSaha}\n\n${wpEvTakim}: ${wpEvSkor}\n${wpMisTakim}: ${wpMisSkor}\n\n${wpDurumNotu}`;

                    const hamSube = String(seciliKomiser?.sehir || aktifSehir || 'izmir').toLowerCase();
                    const subeYonetimAdi =
                        hamSube === 'genelmerkez'
                            ? 'Genel Merkez Yönetimine'
                            : `${turkceBuyukHarf(hamSube)} Şube Yönetimine`;

                    // Otomatik kapanma YOK: Kullanıcı "✓ TAMAM" butonuna basana kadar ekranda sabit kalır
                    setGonderimAnimasyon((prev) =>
                        prev
                            ? {
                                  ...prev,
                                  asama: 'tamamlandi',
                                  baslik: kayitTuru === 'detayli'
                                      ? (oncedenDetayliVar ? 'RAPORUNUZ GÜNCELLENDİ!' : 'SKOR VE RAPOR GÖREVİNİZ TAMAMLANDI!')
                                      : (oncedenSkorVar ? 'HIZLI SKORUNUZ GÜNCELLENDİ!' : 'HIZLI SKORUNUZ GÖNDERİLDİ!'),
                                  altMesaj: kayitTuru === 'detayli'
                                      ? `✅ Hızlı skor göreviniz ve müsabaka raporu göreviniz eksiksiz tamamlanarak ${subeYonetimAdi} iletilmiştir.`
                                      : (gorevBitti
                                          ? `✅ Hızlı skorunuz ${subeYonetimAdi} başarıyla gönderildi ve bu müsabaka için bildirim göreviniz tamamlandı.`
                                          : `✅ Hızlı skorunuz ${subeYonetimAdi} gönderildi.\n📌 Sıradaki göreviniz: Daha sonra en kısa sürede müsabaka raporunuzu da tamamlayıp göndermeniz gerekmektedir.`),
                                  whatsappRehberNotu: kayitTuru === 'detayli'
                                      ? '💡 (Hatırlatma: Eğer henüz göndermemiş iseniz, bu maçın hızlı skorunu aşağıdaki butondan tekrar kopyalayıp hiç yazı yazmadan WhatsApp grubunuza yapıştırabilirsiniz.)'
                                      : '📲 Şimdi hızlı skoru WhatsApp grubunuzda paylaşmak için aşağıdaki "WHATSAPP İÇİN KOPYALA" butonuna basın; hiç yazı yazmadan direkt WhatsApp grubunuza yapıştırarak maçı raporlayınız:',
                                  whatsappMetni: hazirWhatsappMetni
                              }
                            : null
                    );
                } else {
                    setGonderimAnimasyon(null);
                    alert("Hata oluştu: " + error.message);
                }
            } catch (err) {
                setGonderimAnimasyon(null);
                alert("Bağlantı hatası!");
            } finally {
                setSkorKaydediliyor(false);
            }
        };

        // 🔥 TEBELLÜĞ BEKLEYEN MAÇLAR İÇİN TATLI DİNG-DONG ALARMI 🔥
        useEffect(() => {
            let interval: any;
            let audioCtx: any;

            // Giriş yapılmışsa ve bekleyen maç varsa
            if (aktifEkran !== 'giris' && tebellugBekleyenSayisi > 0) {
                try {
                    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
                    audioCtx = new AudioContext();

                    const playDingDong = () => {
                        if (audioCtx.state === 'suspended') audioCtx.resume();
                        const now = audioCtx.currentTime;

                        // 1. Ses (Ding - İnce Nota)
                        const osc1 = audioCtx.createOscillator();
                        const gain1 = audioCtx.createGain();
                        osc1.type = 'sine';
                        osc1.frequency.setValueAtTime(880, now);
                        gain1.gain.setValueAtTime(0, now);
                        gain1.gain.linearRampToValueAtTime(0.15, now + 0.05);
                        gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
                        osc1.connect(gain1);
                        gain1.connect(audioCtx.destination);
                        osc1.start(now);
                        osc1.stop(now + 0.5);

                        // 2. Ses (Dong - Kalın Nota)
                        const osc2 = audioCtx.createOscillator();
                        const gain2 = audioCtx.createGain();
                        osc2.type = 'sine';
                        osc2.frequency.setValueAtTime(700, now + 0.3);
                        gain2.gain.setValueAtTime(0, now + 0.3);
                        gain2.gain.linearRampToValueAtTime(0.2, now + 0.35);
                        gain2.gain.exponentialRampToValueAtTime(0.01, now + 1.2);
                        osc2.connect(gain2);
                        gain2.connect(audioCtx.destination);
                        osc2.start(now + 0.3);
                        osc2.stop(now + 1.2);
                    };

                    // Sayfa açıldığında 1 saniye sonra ilk uyarıyı çal
                    setTimeout(playDingDong, 1000);

                    // Tebellüğ edilene kadar HER 10 SANİYEDE BİR ÇALMAYA DEVAM ET!
                    interval = setInterval(playDingDong, 10000);

                } catch (e) {
                    console.log("Tarayıcı ses API'sini engelliyor olabilir.");
                }
            }

            return () => {
                if (interval) clearInterval(interval);
                if (audioCtx && audioCtx.state !== 'closed') audioCtx.close();
            };
        }, [aktifEkran, tebellugBekleyenSayisi]);

        // ==========================================
        // COMPONENT GÖRSEL FONKSİYONLARI
        // ==========================================
        // ==========================================
        // COMPONENT GÖRSEL FONKSİYONLARI
        // ==========================================
        const renderOrtakHeader = (geriDonusuGoster = false) => {
            const isTest = typeof window !== 'undefined' && (window.location.hostname.includes('vercel.app') || window.location.hostname.includes('localhost'));
            
            return (
                <div className="sticky top-0 z-50 w-full transition-all duration-300 shadow-md">
                    {/* 🔥 DİNAMİK TEST ORTAMI UYARISI 🔥 */}
                    {isTest && (
                        <div className="bg-red-600 text-white text-center text-[10px] md:text-xs font-black tracking-widest py-1.5 shadow-inner w-full">
                            ⚠️ DİKKAT: ŞU AN TEST (GELİŞTİRİCİ) EKRANINDASINIZ ⚠️
                        </div>
                    )}
                    
                    <header className="bg-slate-800 text-white w-full p-0 m-0">
                        <div className="w-full flex flex-col items-center p-0 m-0">

                            {/* 1. KAT: LOGO ALANI (Sıfıra Sıfır, Aşağı Kaydırınca Gizlenir) */}
                            <div className={`w-full bg-white flex justify-center items-center transition-all duration-500 origin-top overflow-hidden ${kucukHeader ? 'max-h-0 opacity-0' : 'max-h-[150px] opacity-100'}`}>
                                <img
                                    src={`/${aktifSehir}-logo.png`}
                                    alt="TFSKD Logo"
                                    className="w-full max-w-lg h-auto object-contain block m-0 p-0" />
                            </div>

                            {/* 2. KAT: HAFTA VE BUTONLAR (Kompakt ve Dar) */}
                            <div className={`w-full max-w-4xl mx-auto flex justify-between items-end transition-all duration-300 px-2 py-1`}>

                                {/* SOL TARAF: HAFTA BİLGİSİ */}
                                <div className="inline-block bg-slate-900 px-2 py-1 rounded border border-slate-700 shadow-sm shrink-0">
                                    <p className="text-white text-[11px] md:text-sm font-black tracking-widest leading-none m-0">
                                        {globalAktifHaftaNo}. PROGRAM HAFTASI
                                        <span className="block text-blue-300 font-bold text-[9px] md:text-[10px] mt-0.5">
                                            ({haftaTarihAraligi ? haftaTarihAraligi : '20 - 26 Aralık 2026'})
                                        </span>
                                    </p>
                                </div>

                                {/* SAĞ TARAF: BUTON (Geri Dön veya Çıkış) */}
                                <div className="shrink-0 flex items-end">
                                    {geriDonusuGoster ? (
                                        <button onClick={() => { setAktifEkran('dashboard'); setArsivAcik(false); } } className="flex items-center justify-center bg-slate-700 hover:bg-slate-600 text-white text-[10px] md:text-sm font-black py-1.5 px-3 rounded shadow transition-colors tracking-widest leading-none m-0">
                                            GERİ DÖN
                                        </button>
                                    ) : (
                                        <button onClick={cikisYap} className="flex items-center justify-center bg-red-700 hover:bg-red-800 text-white text-[10px] md:text-sm font-black py-1.5 px-3 rounded shadow transition-colors tracking-widest leading-none m-0">
                                            ÇIKIŞ
                                        </button>
                                    )}

                                </div>
                            </div>
                        </div>
                    </header>
                    {/* MİNE: HER YERDEN GÖRÜNEN SABİT UYARI BARI (Navbar'ın içinde güvende!) */}
                    {tebellugBekleyenSayisi > 0 && aktifEkran !== 'gorevKartlari' && (
                        <button onClick={() => setAktifEkran('gorevKartlari')} className="w-full bg-amber-500 hover:bg-amber-600 text-amber-950 px-4 py-2.5 text-center text-xs md:text-sm font-black tracking-widest shadow-md flex justify-center items-center cursor-pointer">
                            <span className="text-xl animate-bounce">⚠️</span>
                            <span className="mx-2">DİKKAT: YENİ ATANAN GÖREVİNİZ VAR! LÜTFEN TIKLAYIP TEBELLÜĞ EDİNİZ</span>
                            <span className="text-xl animate-bounce">⚠️</span>
                        </button>
                    )}

                </div>
            );
        };
        const renderGunSatiri = (key: string, label: string) => {
            const g = gunler[key];
            return (
                <div key={key} className={`border ${g.active ? 'border-blue-400 bg-blue-50/50 shadow-sm' : 'border-slate-200 bg-white'} rounded-xl overflow-hidden mb-3 transition-colors`}>
                    <label className={`flex items-center gap-3 p-4 cursor-pointer transition-colors ${g.active ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
                        <input type="checkbox" checked={g.active} onChange={(e: any) => updateGun(key, 'active', e.target.checked)} className="w-6 h-6 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" />
                        <span className={`font-bold text-lg ${g.active ? 'text-blue-800' : 'text-slate-600'}`}>{turkceBuyukHarf(label)}</span>
                    </label>
                    {g.active && (
                        <div className="p-4 border-t border-blue-100 bg-white animate-fade-in-down space-y-4">
                            <div className="flex flex-wrap gap-6 bg-slate-50 p-3 rounded-lg border border-slate-200 shadow-sm">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={g.merkez} onChange={(e: any) => updateGun(key, 'merkez', e.target.checked)} className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500" />
                                    <span className="text-sm font-bold text-slate-700">MERKEZ</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={g.deplasman} onChange={(e: any) => updateGun(key, 'deplasman', e.target.checked)} className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500" />
                                    <span className="text-sm font-bold text-slate-700">DEPLASMAN</span>
                                </label>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 shadow-sm">
                                <label className="flex items-center gap-3 cursor-pointer mb-3 pb-3 border-b border-slate-200">
                                    <input type="checkbox" checked={g.tumGun} onChange={(e: any) => updateGun(key, 'tumGun', e.target.checked)} className="w-6 h-6 text-green-600 rounded focus:ring-green-500" />
                                    <span className="text-base font-bold text-slate-800">TÜM GÜN MÜSAİTİM</span>
                                </label>
                                {!g.tumGun && (
                                    <div className="mt-2 animate-fade-in-down">
                                        <div className="flex items-center gap-4">
                                            <div className="flex-1">
                                                <label className="block text-xs tracking-wider font-bold text-slate-500 mb-1">BAŞLANGIÇ SAATİ</label>
                                                <input type="time" value={g.baslangic} onChange={(e: any) => updateGun(key, 'baslangic', e.target.value)} className="w-full p-3 border-2 border-slate-300 rounded-lg focus:border-blue-500 font-mono text-base" />
                                            </div>
                                            <span className="text-slate-400 font-bold mt-5">-</span>
                                            <div className="flex-1">
                                                <label className="block text-xs tracking-wider font-bold text-slate-500 mb-1">BİTİŞ SAATİ</label>
                                                <input type="time" value={g.bitis} onChange={(e: any) => updateGun(key, 'bitis', e.target.value)} className="w-full p-3 border-2 border-slate-300 rounded-lg focus:border-blue-500 font-mono text-base" />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            );
        };

        const renderOrjinalGorevKarti = (mac: any, isArsiv: boolean = false) => {
            if (!mac) return null;
            const statuBul = (katAdi: string) => {
                if (!katAdi) return null;
                const macIsmi = turkceBuyukHarf(katAdi).replace(/\bPLAY\s*-?\s*OFF\b/g, '').trim();
                const macAnaKat = getAnaKategori(macIsmi);
                if (macAnaKat === 'profesyonel') return null;

                return tumStatuler.find((st: any) => {
                    if (!st.kategori_anahtar) return false;
                    const stAnahtar = turkceBuyukHarf(st.kategori_anahtar).trim();
                    if (getAnaKategori(stAnahtar) !== macAnaKat) return false;

                    // P.G.L ve eski BAL eşleşmesi
                    const macPglMi = macIsmi.includes('P.G.L') || macIsmi.includes('PGL') || macIsmi.includes('PROFESYONELLİĞE') || macIsmi.includes('BAL') || macIsmi.includes('BÖLGESEL');
                    const stPglMi = stAnahtar.includes('P.G.L') || stAnahtar.includes('PGL') || stAnahtar.includes('BAL');
                    if (macPglMi && stPglMi) return true;

                    // Yaş grubu eşleşmesi (U11-U19 Yerel ve Gelişim kendi grupları içinde eşleşir)
                    const macYas = macIsmi.match(/U\s*-?\s*(\d{2})/);
                    const stYas = stAnahtar.match(/U\s*-?\s*(\d{2})/);
                    if (macYas && stYas) return macYas[1] === stYas[1];

                    if (macAnaKat === 'kadin' && stAnahtar.includes('KADIN')) return true;

                    return macIsmi.includes(stAnahtar) || stAnahtar.includes(macIsmi);
                });
            };
            const bagliStatu = statuBul(mac.kategori_adi);
        const skorGoster = isArsiv && mac.skor_girildi;
        const parsedDetay = parseDetay(mac.tff_rapor_detaylari);

        // 🔥 GİZLİLİK ZIRHI: Raporu ve Hakemleri Kim Görebilir? 🔥
        const kendiMaciMi = String(seciliKomiser?.komiser_id) === String(mac.komiser_id);
        const isSuperAdminLocal = String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735');
        const raporGormeyeYetkili = isSuperAdminLocal || kendiMaciMi;

        return (
                <div className="bg-white border-l-4 border-slate-800 shadow-sm rounded-r-xl p-4 md:p-5 mb-4 transition-shadow hover:shadow-md border border-slate-200">
                    <div className="mb-3 border-b border-slate-100 pb-3">
                        {skorGoster ? (
                            <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-4">
                                    <span className="font-black text-slate-900 text-sm md:text-lg leading-tight truncate">{turkceBuyukHarf(mac.ev_sahibi || '-')}</span>
                                    <span className="font-black text-base md:text-xl text-white bg-slate-800 px-3 py-1 rounded shadow-inner whitespace-nowrap min-w-[40px] text-center">{mac.ev_sahibi_skor}</span>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <span className="font-black text-slate-900 text-sm md:text-lg leading-tight truncate">{turkceBuyukHarf(mac.misafir_takim || '-')}</span>
                                    <span className="font-black text-base md:text-xl text-white bg-slate-800 px-3 py-1 rounded shadow-inner whitespace-nowrap min-w-[40px] text-center">{mac.misafir_skor}</span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2">
                                <span className="font-black text-slate-900 text-sm md:text-lg leading-tight truncate">{turkceBuyukHarf(mac.ev_sahibi || '-')}</span>
                                <span className="font-black text-slate-900 text-sm md:text-lg leading-tight truncate">{turkceBuyukHarf(mac.misafir_takim || '-')}</span>
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3 text-sm text-slate-700 mt-2 bg-slate-50 p-2 md:p-3 rounded-lg border border-slate-100">
                        <div className="flex flex-col">
                            <span className="text-[10px] md:text-xs text-slate-400 mb-0.5 font-semibold tracking-wider">TARİH & SAAT</span>
                            <span className="font-bold text-slate-800 text-xs md:text-sm">{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[10px] md:text-xs text-slate-400 mb-0.5 font-semibold tracking-wider">SAHA</span>
                            <span className="font-bold text-slate-800 text-xs md:text-sm leading-tight">{turkceBuyukHarf(mac.saha || '-')}</span>
                        </div>
                        <div className="flex flex-col sm:mt-2 pt-2 sm:pt-3 border-t border-slate-200">
                            <div className="flex justify-between items-center mb-0.5">
                                <span className="text-[10px] md:text-xs text-slate-400 font-semibold tracking-wider">KATEGORİ / LİG</span>
                                {bagliStatu && (
                                    <button onClick={() => setAcikStatu(bagliStatu)} className="text-[9px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-bold transition-colors flex items-center gap-1 shadow-sm">
                                        STATÜ İNCELE
                                    </button>
                                )}
                            </div>
                            <span className="font-bold text-slate-800 text-xs md:text-sm leading-tight">
                                {turkceBuyukHarf(mac.kategori_adi || '-')} <span className="text-[9px] md:text-xs font-normal text-slate-500 block sm:inline mt-0.5 sm:mt-0 sm:ml-1">(KOD: {formatMacKodu(mac?.mac_kodu)})</span>
                            </span>
                        </div>
                        <div className="flex flex-col sm:mt-2 pt-2 sm:pt-3 border-t border-slate-200">
                            <span className="text-[10px] md:text-xs text-slate-400 mb-0.5 font-semibold tracking-wider">ATANAN GÖREV</span>
                            <span className="font-extrabold text-blue-700 text-xs md:text-sm">{turkceBuyukHarf(gorevTuruBelirle(mac.kategori_adi, mac.mac_kodu))}</span>
                        </div>
                        {/* 🔥 SADECE ÖNDER ASLAN (SÜPER ADMİN) İÇİN GÖRÜNEN ANALİZ BUTONU 🔥 */}
                        {(String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735')) && (
                            <button onClick={() => { if(typeof analizModaliniAc !== 'undefined') { analizModaliniAc(mac); } else { setAnalizAcikMac(mac); } }} className="w-full bg-indigo-900/10 hover:bg-indigo-900/20 text-indigo-700 border border-indigo-200 mt-4 font-bold py-2.5 rounded-lg text-[10px] md:text-xs transition-colors flex items-center justify-center gap-2 shadow-sm">
                                <span className="text-sm">📊</span> MAÇ ÖNÜ ANALİZİ VE PUAN DURUMU (TEST)
                            </button>
                        )}
                        {isArsiv && mac.skor_girildi && raporGormeyeYetkili && (
                            <div className="col-span-1 sm:col-span-2 flex flex-col sm:mt-2 pt-2 sm:pt-3 border-t border-slate-200">
                                <span className="text-[10px] md:text-xs text-slate-400 mb-2 font-semibold tracking-wider">MÜSABAKA GÖREVLİLERİ</span>
                                <div className="flex flex-col gap-1.5">
                                    {parsedDetay.hakem && <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[11px] text-slate-500 font-bold">HAKEM:</span><span className="text-xs font-black text-slate-800">{turkceBuyukHarf(parsedDetay.hakem)}</span></div>}
                                    {parsedDetay.y_hakem_1 && <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[11px] text-slate-500 font-bold">1. YARDIMCI HAKEM:</span><span className="text-xs font-black text-slate-800">{turkceBuyukHarf(parsedDetay.y_hakem_1)}</span></div>}
                                    {parsedDetay.y_hakem_2 && <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[11px] text-slate-500 font-bold">2. YARDIMCI HAKEM:</span><span className="text-xs font-black text-slate-800">{turkceBuyukHarf(parsedDetay.y_hakem_2)}</span></div>}
                                    {parsedDetay.hakem_4 && <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[11px] text-slate-500 font-bold">4. HAKEM:</span><span className="text-xs font-black text-slate-800">{turkceBuyukHarf(parsedDetay.hakem_4)}</span></div>}
                                    {parsedDetay.gozlemci && <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[11px] text-slate-500 font-bold">GÖZLEMCİ:</span><span className="text-xs font-black text-slate-800">{turkceBuyukHarf(parsedDetay.gozlemci)}</span></div>}
                                    <div className="grid grid-cols-2 gap-2 mt-1">
                                        <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[10px] text-slate-500 font-bold">SAĞLIK GÖREVLİSİ:</span><span className={`text-[10px] font-black px-2 py-0.5 rounded ${parsedDetay.saglik === 'var' || parsedDetay.saglik_adi === 'VAR' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>{parsedDetay.saglik === 'var' || parsedDetay.saglik_adi === 'VAR' ? 'VAR' : 'YOK'}</span></div>
                                        <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-100 shadow-sm"><span className="text-[10px] text-slate-500 font-bold">EMNİYET GÜCÜ:</span><span className={`text-[10px] font-black px-2 py-0.5 rounded ${parsedDetay.guvenlik === 'var' || parsedDetay.guvenlik_amiri === 'VAR' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>{parsedDetay.guvenlik === 'var' || parsedDetay.guvenlik_amiri === 'VAR' ? 'VAR' : 'YOK'}</span></div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                    {isArsiv && mac.skor_girildi && parsedDetay.detayli_kaydedildi && raporGormeyeYetkili && (
                        <div className="mt-3 pt-3 border-t border-slate-200">
                            <button onClick={() => setArsivTamEkranMac(mac)} className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3.5 rounded-lg shadow-sm text-xs md:text-sm tracking-widest flex items-center justify-center gap-2 transition-colors">
                                📄 TFF DETAYLI RAPORUNU GÖRÜNTÜLE
                            </button>
                        </div>
                    )}
                </div>
            );
        };

        // 🔥 GELİŞİM LİGİ DOSYA YÜKLEME KUTUCUĞU (YAYIN İZİNLERİ EKLENDİ) 🔥
        const RenderGelisimUpload = ({ title, imgKey, desc }: { title: string; imgKey: string; desc?: string; }) => {
      const foto = ekRaporFotolar[imgKey];
      return (
          <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg flex items-center justify-between gap-3 shadow-sm mb-2">
              <div className="flex-1">
                  <h5 className="font-bold text-slate-800 text-[11px] uppercase">{title}</h5>
                  {desc && <p className="text-[9px] text-slate-500 mt-0.5">{desc}</p>}
              </div>
              <div className="shrink-0 flex items-center gap-2">
                  {foto && <img src={foto} className="w-10 h-10 object-cover rounded border border-slate-300" alt="Önizleme" />}
                  <label className={`cursor-pointer px-3 py-1.5 rounded shadow-sm text-[10px] font-black transition-colors whitespace-nowrap text-white ${foto ? 'bg-slate-700 hover:bg-slate-800' : 'bg-blue-600 hover:bg-blue-700'}`}>
                      {foto ? '🔄 DEĞİŞTİR' : '📸 YÜKLE'}
                      {/* 🔥 DİKKAT: accept kısmına application/pdf eklendi! 🔥 */}
                      <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => handleFotoYukle(imgKey, e)} />
                  </label>
              </div>
          </div>
      );
  };

        const renderTffRaporu = (mac: any, prefix: string) => {
            const canliOnizlemeMi = prefix === 'aktif';
            const safeRaporDetay = canliOnizlemeMi ? raporDetay : parseDetay(mac?.tff_rapor_detaylari);
            const raporTuru = raporTurunuBelirle(mac?.kategori_adi);
            const hakemModu = getHakemGosterimModu(mac?.kategori_adi);

            const hakemBaslik = hakemModu === 'tek_hakem' ? 'HAKEM' : (hakemModu === 'uc_hakem' ? 'HAKEMLER' : 'HAKEMLER VE GÖZLEMCİ');
            const komiserTamIsim = turkceBuyukHarf(seciliKomiser?.ad_soyad || 'KOMİSER');
            const komiserIlkIsim = typeof komiserTamIsim === 'string' ? komiserTamIsim.split(' ')[0] : 'KOMİSER';
            const komiserTelefon = seciliKomiser?.telefon || '';

            const ihracEvListesi = (Array.isArray(safeRaporDetay?.ihrac_ev) ? safeRaporDetay.ihrac_ev : []).filter(
                (x: any) => x?.forma || x?.isim || x?.lisans
            );
            const ihracMisListesi = (Array.isArray(safeRaporDetay?.ihrac_mis) ? safeRaporDetay.ihrac_mis : []).filter(
                (x: any) => x?.forma || x?.isim || x?.lisans
            );
            const maxSatir = Math.max(ihracEvListesi.length, ihracMisListesi.length, 2);

            const ekRaporlarListesi = Array.isArray(safeRaporDetay?.ek_raporlar) ? safeRaporDetay.ek_raporlar : [];
            const raporTarihi = safeRaporDetay?.islem_saati
                ? new Date(safeRaporDetay.islem_saati).toLocaleDateString('tr-TR')
                : new Date().toLocaleDateString('tr-TR');

            // 🔥 ÖNİZLEME VE PDF İÇİN KESİNTİSİZ OLAY METNİ ZIRHI (tff_not boşsa raporNotu / mac.rapor_notu devreye girer) 🔥
            const birlesikOlayMetni =
                (safeRaporDetay?.tff_not && String(safeRaporDetay.tff_not).trim() !== '')
                    ? String(safeRaporDetay.tff_not)
                    : canliOnizlemeMi
                    ? String(raporNotu || mac?.rapor_notu || '')
                    : String(mac?.rapor_notu || '');

            const gosterilecekEvSkor = canliOnizlemeMi
                ? (macDurumu === 'oynandi' ? (evSkor !== '' ? evSkor : '-') : '-')
                : (mac?.ev_sahibi_skor !== null && mac?.ev_sahibi_skor !== undefined ? mac.ev_sahibi_skor : '-');

            const gosterilecekMisSkor = canliOnizlemeMi
                ? (macDurumu === 'oynandi' ? (misafirSkor !== '' ? misafirSkor : '-') : '-')
                : (mac?.misafir_skor !== null && mac?.misafir_skor !== undefined ? mac.misafir_skor : '-');

            const gelisimPrintFotolar = canliOnizlemeMi
                ? {
                      ...(safeRaporDetay?.gelisim_fotolar || {}),
                      ...Object.keys(ekRaporFotolar)
                          .filter((k: string) => k.startsWith('gelisim_'))
                          .reduce((obj: any, key: string) => {
                              obj[key] = ekRaporFotolar[key];
                              return obj;
                          }, {})
                  }
                : (safeRaporDetay?.gelisim_fotolar || {});

            const renderResmiGorevliIsmi = (deger: any) => (
                <span className="w-full text-[11px] font-black ml-2 block text-black uppercase">
                    {temizHakem(deger) || '-'}
                </span>
            );

            const saglikMetni =
                safeRaporDetay?.saglik === 'var' || safeRaporDetay?.saglik_adi === 'VAR'
                    ? 'VAR'
                    : safeRaporDetay?.saglik === 'yok' || safeRaporDetay?.saglik_adi === 'YOK'
                    ? 'YOK'
                    : '-';

            const guvenlikMetni =
                safeRaporDetay?.guvenlik === 'var' || safeRaporDetay?.guvenlik_amiri === 'VAR'
                    ? 'VAR'
                    : safeRaporDetay?.guvenlik === 'yok' || safeRaporDetay?.guvenlik_amiri === 'YOK'
                    ? 'YOK'
                    : '-';

            const RenderA4Header = () => {
                const katAdi = String(mac?.kategori_adi || '').toLocaleUpperCase('tr-TR');
                let ustBaslik = "GELİŞİM LİGLERİ";
                let sagLogo = "/gelisim-logo.png";

                if (katAdi.includes('KADIN') || katAdi.includes('KIZ')) {
                    if (katAdi.includes('SÜPER')) {
                        ustBaslik = "KADINLAR SÜPER LİGİ";
                        sagLogo = "/kadin-super.png";
                    } else if (katAdi.includes('1. LİG') || katAdi.includes('1.LİG') || katAdi.includes('BİRİNCİ')) {
                        ustBaslik = "KADINLAR 1. LİGİ";
                        sagLogo = "/kadin-1.png";
                    } else if (katAdi.includes('2. LİG') || katAdi.includes('2.LİG') || katAdi.includes('İKİNCİ')) {
                        ustBaslik = "KADINLAR 2. LİGİ";
                        sagLogo = "/kadin-2.png";
                    } else if (katAdi.includes('3. LİG') || katAdi.includes('3.LİG') || katAdi.includes('ÜÇÜNCÜ')) {
                        ustBaslik = "KADINLAR 3. LİGİ";
                        sagLogo = "/kadin-3.png";
                    } else {
                        ustBaslik = "KADIN LİGLERİ";
                        sagLogo = "/kadin-logo.png";
                    }
                }
                return (
                    <div className="flex items-center justify-between mb-4 pb-2 tablo-satir-koru">
                        <div className="w-1/4 flex justify-start items-center"><img src={GELISIM_SOL_LOGO} crossOrigin="anonymous" alt="TFF Sol" className="h-16 md:h-20 w-auto drop-shadow-md" /></div>
                        <div className="text-center flex-col items-center justify-center w-2/4">
                            <h2 className="font-extrabold text-lg md:text-xl uppercase tracking-widest text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                            <h3 className="font-bold text-base md:text-lg uppercase mt-1 text-black">{ustBaslik}</h3>
                            <h3 className="font-bold text-sm md:text-base uppercase mt-1 text-black">MÜSABAKA SAHA KOMİSERİ RAPORU</h3>
                        </div>
                        <div className="w-1/4 flex justify-end items-center"><img src={sagLogo} crossOrigin="anonymous" alt="Lig Sağ Logo" className="h-16 md:h-20 w-auto drop-shadow-md" /></div>
                    </div>
                );
            };

            const RenderA4MatchInfo = ({ isEk = false }: { isEk?: boolean }) => (
                <div className="tablo-satir-koru">
                    <div className={`border border-black font-bold ${isEk ? 'mb-2 text-[10px]' : 'mb-4 text-xs'}`}>
                        <div className="flex border-b border-black text-center bg-slate-100">
                            <div className="w-1/5 border-r border-black p-1 flex items-center justify-center text-[10px] md:text-xs">MAÇ TARİHİ</div>
                            <div className="w-1/5 border-r border-black p-1 flex items-center justify-center text-[10px] md:text-xs">MAÇ SAATİ</div>
                            <div className="w-2/5 border-r border-black p-1 flex items-center justify-center text-[10px] md:text-xs">STAD ADI</div>
                            <div className="w-1/5 p-1 flex items-center justify-center text-[10px] md:text-xs">KATEGORİ</div>
                        </div>
                        <div className="flex text-center uppercase text-[10px] md:text-xs">
                            <div className="w-1/5 border-r border-black p-1">{guvenliTarih(mac.tarih)}</div>
                            <div className="w-1/5 border-r border-black p-1">{guvenliSaat(mac.saat)}</div>
                            <div className="w-2/5 border-r border-black p-1.5 truncate">{turkceBuyukHarf(mac.saha)}</div>
                            <div className="w-1/5 p-1.5 truncate">{turkceBuyukHarf(mac.kategori_adi)}</div>
                        </div>
                    </div>

                    {!isEk ? (
                        <div className="border-2 border-black text-xs font-bold mb-5">
                            <div className="grid grid-cols-6 border-b border-black">
                                <div className="col-span-5 border-r border-black p-2 flex gap-2 items-center"><span className="w-40 text-slate-600">EV SAHİBİ TAKIM ADI</span> <span className="text-sm uppercase">{turkceBuyukHarf(mac.ev_sahibi)}</span></div>
                                <div className="col-span-1 grid grid-cols-2 bg-slate-100"><div className="flex items-center justify-center border-r border-slate-300 text-[10px] text-slate-600 font-bold">SKOR</div><div className="flex items-center justify-center text-xl font-black">{gosterilecekEvSkor}</div></div>
                            </div>
                            <div className="grid grid-cols-6">
                                <div className="col-span-5 border-r border-black p-2 flex gap-2 items-center"><span className="w-40 text-slate-600">MİSAFİR TAKIM ADI</span> <span className="text-sm uppercase">{turkceBuyukHarf(mac.misafir_takim)}</span></div>
                                <div className="col-span-1 grid grid-cols-2 bg-slate-100"><div className="flex items-center justify-center border-r border-slate-300 text-[10px] text-slate-600 font-bold">SKOR</div><div className="flex items-center justify-center text-xl font-black">{gosterilecekMisSkor}</div></div>
                            </div>
                        </div>
                    ) : (
                        <div className="border border-black text-[10px] md:text-xs font-bold mb-4 flex bg-slate-50">
                            <div className="w-1/2 p-1.5 border-r border-black flex gap-2 items-center justify-center"><span className="text-slate-600">EV SAHİBİ:</span> <span className="uppercase truncate font-black">{turkceBuyukHarf(mac.ev_sahibi)}</span></div>
                            <div className="w-1/2 p-1.5 flex gap-2 items-center justify-center"><span className="text-slate-600">MİSAFİR:</span> <span className="uppercase truncate font-black">{turkceBuyukHarf(mac.misafir_takim)}</span></div>
                        </div>
                    )}
                </div>
            );

            const RenderA4Footer = () => (
                <div className="mt-8 border-t border-black pt-3 flex justify-between items-end imza-blogu">
                    <div className="text-[10px] text-slate-500 font-bold">* Bu belge Saha Operasyon Merkezi üzerinden dijital olarak oluşturulmuştur.</div>
                    <div className="text-right">
                        <div className="text-[10px] font-bold">SAHA KOMİSERİ</div>
                        <div className="text-sm font-black uppercase">{komiserTamIsim}</div>
                    </div>
                </div>
            );

            const RenderTamSayfaResim = ({ url, baslik }: { url: string; baslik: string }) => (
                <div className="mb-4">
                    <h3 className="text-center font-black text-lg tracking-widest uppercase mb-4 py-2 bg-slate-100 border border-slate-300 rounded">{baslik}</h3>
                    <div className="border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-2 min-h-[420px]">
                        <img src={url} crossOrigin="anonymous" alt={baslik} className="max-w-full max-h-[700px] object-contain shadow-sm" />
                    </div>
                </div>
            );

            return (
                <div id={`${prefix}-form-${mac?.id}`} className="rapor-akis-kapsayici min-w-[700px] max-w-[790px] w-full bg-white p-6 border-2 border-black relative font-sans text-black shadow-sm mx-auto block space-y-6 mobile-zoom">
                    <style dangerouslySetInnerHTML={{ __html: `@media (max-width: 768px) { .mobile-zoom { zoom: 0.5; } }` }} />

                    {raporTuru === 'amator' && (
                        <div className="border-[3px] border-double border-slate-700 p-5 block">
                            <div className="flex flex-col items-center mb-5 border-b-[3px] border-double border-red-600 pb-4 relative tablo-satir-koru">
                                <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF Merkez" className="h-16 w-auto mb-2 drop-shadow-md" />
                                <div className="text-[10px] font-black tracking-widest text-[#E30A17] mb-1">TFF</div>
                                <h2 className="font-extrabold text-xl md:text-2xl tracking-widest mt-1 text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                                <h3 className="font-bold text-lg md:text-xl mt-1 text-black">SAHA KOMİSERİ RAPORU</h3>
                            </div>

                            <div className="grid grid-cols-2 gap-0 border border-black mb-5 text-black tablo-satir-koru">
                                <div className="border-r border-black p-2 flex flex-col justify-center border-b border-dashed"><div className="flex items-center gap-2"><span className="text-[10px] font-bold">MÜSABAKANIN YAPILDIĞI YER:</span> <span className="font-black text-xl tracking-wider">{turkceBuyukHarf(aktifSehir)}</span></div></div>
                                <div className="p-2 border-b border-dashed border-black"><div className="flex justify-between items-center"><span className="text-[10px] font-bold">MÜSABAKA NO:</span> <span className="font-bold text-sm text-black">{formatMacKodu(mac?.mac_kodu)}</span></div></div>
                                <div className="p-2 border-r border-b border-dashed border-black bg-slate-100/50 text-center font-bold text-xs">KARŞILAŞAN KULÜPLER</div>
                                <div className="p-2 border-b border-dashed border-black"><div className="flex justify-between items-center"><span className="text-[10px] font-bold">STAD ADI:</span> <span className="font-bold text-xs text-right truncate w-3/4 text-black">{turkceBuyukHarf(mac?.saha || '-')}</span></div></div>
                                <div className="grid grid-cols-4 border-b border-dashed border-black border-r border-l-0">
                                    <div className="col-span-3 p-2 flex flex-col justify-center border-r border-dashed border-black"><div className="flex gap-2"><span className="text-[10px] font-bold w-12">EV SAHİBİ:</span> <span className="font-bold text-xs truncate text-black">{turkceBuyukHarf(mac?.ev_sahibi || '-')}</span></div></div>
                                    <div className="col-span-1 p-2 flex flex-col items-center justify-center bg-slate-100/30 border-r-0"><span className="text-[10px] font-bold mb-1">SKOR</span><span className="font-black text-lg text-black">{gosterilecekEvSkor}</span></div>
                                </div>
                                <div className="p-2 border-b border-dashed border-black flex justify-between items-center"><span className="text-[10px] font-bold w-12">KATEGORİ:</span> <span className="font-bold text-[10px] text-right truncate w-2/3 text-black">{turkceBuyukHarf(mac?.kategori_adi || '-')}</span></div>
                                <div className="grid grid-cols-4 border-b border-black border-r border-l-0">
                                    <div className="col-span-3 p-2 flex flex-col justify-center border-r border-dashed border-black"><div className="flex gap-2"><span className="text-[10px] font-bold w-12">MİSAFİR:</span> <span className="font-bold text-xs truncate text-black">{turkceBuyukHarf(mac?.misafir_takim || '-')}</span></div></div>
                                    <div className="col-span-1 p-2 flex flex-col items-center justify-center bg-slate-100/30 border-r-0"><span className="font-black text-lg text-black">{gosterilecekMisSkor}</span></div>
                                </div>
                                <div className="flex flex-col border-b border-black">
                                    <div className="p-2 flex justify-between items-center border-b border-dashed border-black"><span className="text-[10px] font-bold">TARİH:</span> <span className="font-bold text-xs text-black">{guvenliTarih(mac?.tarih)}</span></div>
                                    <div className="p-2 flex justify-between items-center"><span className="text-[10px] font-bold">SAAT:</span> <span className="font-bold text-xs text-black">{guvenliSaat(mac?.saat)}</span></div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-0 border border-black mb-5 text-black tablo-satir-koru">
                                <div className="bg-slate-100/50 p-1.5 border-r border-b border-dashed border-black text-center text-[11px] font-bold">{hakemBaslik}</div>
                                <div className="bg-slate-100/50 p-1.5 border-b border-dashed border-black text-center text-[11px] font-bold">MÜSABAKADA GÖREVLİ PERSONELLER</div>
                                <div className="border-r border-black flex flex-col">
                                    <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between">
                                        <span className="text-[10px] font-bold w-24 shrink-0">HAKEM</span>
                                        {renderResmiGorevliIsmi(safeRaporDetay?.hakem)}
                                    </div>
                                    {hakemModu !== 'tek_hakem' && (
                                        <>
                                            <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-24 shrink-0">1.YRD.HAKEM</span> {renderResmiGorevliIsmi(safeRaporDetay?.y_hakem_1)}</div>
                                            <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-24 shrink-0">2.YRD.HAKEM</span> {renderResmiGorevliIsmi(safeRaporDetay?.y_hakem_2)}</div>
                                        </>
                                    )}
                                    {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') && (
                                        <div className="flex p-1.5 items-center justify-between border-b border-dashed border-black"><span className="text-[10px] font-bold w-24 shrink-0">4.HAKEM</span> {renderResmiGorevliIsmi(safeRaporDetay?.hakem_4)}</div>
                                    )}
                                    {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu' || hakemModu === 'uc_ve_gozlemci') && (
                                        <div className="flex p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-24 shrink-0">GÖZLEMCİ</span> {renderResmiGorevliIsmi(safeRaporDetay?.gozlemci)}</div>
                                    )}
                                </div>
                                <div className="flex flex-col">
                                    <div className="flex border-b border-dashed border-black p-2 items-center justify-between flex-1">
                                        <span className="text-[10px] font-bold w-28">SAĞLIK MEMURU</span>
                                        <span className="text-xs font-black text-center flex-1">{saglikMetni}{safeRaporDetay?.saglik === 'var' && safeRaporDetay?.saglik_adi ? ` (${safeRaporDetay.saglik_adi})` : ''}</span>
                                    </div>
                                    <div className="flex p-2 items-center justify-between flex-1">
                                        <span className="text-[10px] font-bold w-28">GÜVENLİK</span>
                                        <span className="text-xs font-black text-center flex-1">{guvenlikMetni}{safeRaporDetay?.guvenlik === 'var' && safeRaporDetay?.guvenlik_amiri ? ` (${safeRaporDetay.guvenlik_amiri})` : ''}</span>
                                    </div>
                                </div>
                            </div>

                            <h3 className="text-center font-black tracking-widest text-sm mb-2 border-b-2 border-black w-32 mx-auto pb-1 text-black tablo-satir-koru">İ H R A Ç L A R</h3>
                            <div className="border border-black mb-5 text-black tablo-satir-koru">
                                <div className="grid grid-cols-2 text-center text-xs font-bold border-b border-black">
                                    <div className="p-1.5 border-r border-black bg-slate-100/50">EV SAHİBİ KULÜP</div><div className="p-1.5 bg-slate-100/50">MİSAFİR KULÜP</div>
                                </div>
                                <div className="grid grid-cols-2 text-center text-[9px] font-bold border-b border-black bg-slate-50">
                                    <div className="grid grid-cols-12 border-r border-black"><div className="col-span-3 p-1 border-r border-dashed border-black">FORMA / GÖREV</div><div className="col-span-6 p-1 border-r border-dashed border-black">ADI SOYADI</div><div className="col-span-3 p-1">LİSANS NO</div></div>
                                    <div className="grid grid-cols-12"><div className="col-span-3 p-1 border-r border-dashed border-black">FORMA / GÖREV</div><div className="col-span-6 p-1 border-r border-dashed border-black">ADI SOYADI</div><div className="col-span-3 p-1">LİSANS NO</div></div>
                                </div>
                                {Array.from({ length: maxSatir }).map((_, idx: number) => {
                                    const evForma = String(ihracEvListesi[idx]?.forma || '');
                                    const misForma = String(ihracMisListesi[idx]?.forma || '');
                                    return (
                                        <div key={`ihrac-${idx}`} className="grid grid-cols-2 text-center text-[11px] border-b border-dashed border-black last:border-b-0 min-h-[28px]">
                                            <div className="grid grid-cols-12 border-r border-black items-center">
                                                <div className={`col-span-3 p-1 border-r border-dashed border-black font-black leading-tight break-words ${evForma.length > 3 ? 'text-[8.5px]' : 'text-[11px]'}`}>{evForma}</div>
                                                <div className="col-span-6 p-1 border-r border-dashed border-black font-bold text-left px-2 leading-tight break-words">{ihracEvListesi[idx]?.isim || ''}</div>
                                                <div className="col-span-3 p-1 font-bold text-[10px] break-all">{ihracEvListesi[idx]?.lisans || ''}</div>
                                            </div>
                                            <div className="grid grid-cols-12 items-center">
                                                <div className={`col-span-3 p-1 border-r border-dashed border-black font-black leading-tight break-words ${misForma.length > 3 ? 'text-[8.5px]' : 'text-[11px]'}`}>{misForma}</div>
                                                <div className="col-span-6 p-1 border-r border-dashed border-black font-bold text-left px-2 leading-tight break-words">{ihracMisListesi[idx]?.isim || ''}</div>
                                                <div className="col-span-3 p-1 font-bold text-[10px] break-all">{ihracMisListesi[idx]?.lisans || ''}</div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="mb-6 text-black block">
                                <h3 className="font-bold text-xs text-center border-b border-black pb-1 mb-2 tracking-wide">SEYİRCİ TAŞKINLIKLARI, YÖNETİCİ VE FUTBOLCULARIN HAREKET VE TUTUMLARI</h3>
                                <div className="olay-metni-alani w-full font-serif text-[13px] leading-relaxed min-h-[180px] border border-slate-400 p-3.5 rounded-md whitespace-pre-wrap break-words text-black">
                                    {birlesikOlayMetni.trim() !== '' ? birlesikOlayMetni : 'Müsabaka olaysız tamamlanmıştır.'}
                                </div>
                            </div>

                            <div className="flex justify-between items-end px-4 mt-8 pt-4 text-black imza-blogu">
                                <div className="text-xs font-bold">Rapor düzenlenme tarihi: <span className="ml-2 border-b border-dotted border-black px-2 pb-0.5">{raporTarihi}</span></div>
                                <div className="text-center"><div className="font-serif text-2xl text-slate-800 -mb-2 italic opacity-80" style={{ fontFamily: "'Brush Script MT', cursive" }}>{komiserIlkIsim}</div><div className="font-bold text-sm border-b border-black px-4 pb-1">{komiserTamIsim}</div><div className="text-[10px] text-slate-500">GSM Telefon No: {komiserTelefon}</div><div className="text-[10px] font-bold mt-1">SAHA KOMİSERİ</div></div>
                            </div>
                        </div>
                    )}

                    {raporTuru === 'gelisim' && (
                        <div className="border-[3px] border-double border-slate-700 p-5 bg-white text-black font-sans block">
                            <RenderA4Header />
                            <RenderA4MatchInfo />

                            <h3 className="font-bold text-sm mb-1">GÖREVLİLER</h3>
                            <div className="border border-black text-xs font-bold mb-5 tablo-satir-koru">
                                <div className="flex border-b border-black bg-slate-100"><div className="w-1/3 border-r border-black p-1.5">GÖREVİ</div><div className="w-2/3 p-1.5">ADI SOYADI</div></div>
                                <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">HAKEM</div><div className="w-2/3 p-1.5 flex items-center">{renderResmiGorevliIsmi(safeRaporDetay?.hakem)}</div></div>
                                {hakemModu !== 'tek_hakem' && (
                                    <>
                                        <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">YARDIMCI HAKEM 1</div><div className="w-2/3 p-1.5 flex items-center">{renderResmiGorevliIsmi(safeRaporDetay?.y_hakem_1)}</div></div>
                                        <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">YARDIMCI HAKEM 2</div><div className="w-2/3 p-1.5 flex items-center">{renderResmiGorevliIsmi(safeRaporDetay?.y_hakem_2)}</div></div>
                                    </>
                                )}
                                {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') && (
                                    <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">4.HAKEM</div><div className="w-2/3 p-1.5 flex items-center">{renderResmiGorevliIsmi(safeRaporDetay?.hakem_4)}</div></div>
                                )}
                                {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu' || hakemModu === 'uc_ve_gozlemci') && (
                                    <div className="flex"><div className="w-1/3 border-r border-black p-1.5">GÖZLEMCİ</div><div className="w-2/3 p-1.5 flex items-center">{renderResmiGorevliIsmi(safeRaporDetay?.gozlemci)}</div></div>
                                )}
                            </div>

                            <div className="border border-black text-xs font-bold mb-5 w-2/3 tablo-satir-koru">
                                <div className="flex border-b border-black">
                                    <div className="w-1/2 border-r border-black p-1.5 bg-slate-50">GÜVENLİK GÖREVLİSİ</div>
                                    <div className="w-1/2 p-1.5 text-center font-black">{guvenlikMetni}</div>
                                </div>
                                {safeRaporDetay?.guvenlik === 'var' && (
                                    <>
                                        <div className="flex border-b border-black bg-slate-50/50"><div className="w-1/2 border-r border-black p-1.5 text-[10px] text-slate-700">↳ GÜVENLİK AMİRİ ADI SOYADI</div><div className="w-1/2 p-1.5 font-black">{temizHakem(safeRaporDetay?.guvenlik_amiri)}</div></div>
                                        <div className="flex border-b border-black bg-slate-50/50"><div className="w-1/2 border-r border-black p-1.5 text-[10px] text-slate-700">↳ GÜVENLİK AMİRİ TELEFON</div><div className="w-1/2 p-1.5 font-black">{temizHakem(safeRaporDetay?.guvenlik_telefon)}</div></div>
                                    </>
                                )}
                                <div className="flex border-b border-black">
                                    <div className="w-1/2 border-r border-black p-1.5 bg-slate-50">SAĞLIK MEMURU</div>
                                    <div className="w-1/2 p-1.5 text-center font-black">{saglikMetni}</div>
                                </div>
                                {safeRaporDetay?.saglik === 'var' && (
                                    <>
                                        <div className="flex border-b border-black bg-slate-50/50"><div className="w-1/2 border-r border-black p-1.5 text-[10px] text-slate-700">↳ SAĞLIK MEMURU ADI SOYADI</div><div className="w-1/2 p-1.5 font-black">{temizHakem(safeRaporDetay?.saglik_adi)}</div></div>
                                        <div className="flex bg-slate-50/50"><div className="w-1/2 border-r border-black p-1.5 text-[10px] text-slate-700">↳ SAĞLIK MEMURU TELEFON</div><div className="w-1/2 p-1.5 font-black">{temizHakem(safeRaporDetay?.saglik_telefon)}</div></div>
                                    </>
                                )}
                            </div>

                            <div className="bg-slate-100 p-2 font-black text-sm mb-2">I) ORGANİZASYON :</div>
                            <div className="mb-4 text-xs font-medium space-y-1">
                                <p className="mb-2">(a) Saha Komiserinin oyun alanına gidişi ve oyun alanını kontrolü</p>
                                {gelisimOrganizasyon.map((soru: any) => renderGelisimCheckbox(soru.text, safeRaporDetay?.gelisim_sorular?.[soru.id], () => {}, soru.id, false))}
                                <p className="mt-4 mb-1">(b) Müsabaka sonu değerlendirmesi</p>
                                <div className="olay-metni-alani w-full border-b border-dashed border-black min-h-[32px] py-1">{safeRaporDetay?.gelisim_sorular?.degerlendirme || ''}</div>
                            </div>

                            <div className="bg-slate-100 p-2 font-black text-sm mb-2">II) TEKNİK HUSUSLAR :</div>
                            <div className="mb-4 text-xs font-medium space-y-1">
                                <p className="mb-2">a) Aşağıdaki tesis / malzemeler standartlara uygun mudur? (dk. -60&apos;da kontrol edilecektir)</p>
                                {gelisimTeknik.map((soru: any) => renderGelisimCheckbox(soru.text, safeRaporDetay?.gelisim_sorular?.[soru.id], () => {}, soru.id, false))}
                                <div className="mt-4 space-y-2">
                                    {renderGelisimCheckbox("b) Her iki kulüp Müsabaka isim listelerinin, kulüp lisansları ile akreditasyon listelerinin kontrolleri yapılarak hakemlere teslimi denetlendi mi?", safeRaporDetay?.gelisim_sorular?.isim_listeleri, () => {}, 'isim_listeleri', false)}
                                    {renderGelisimCheckbox("c) Takımlar koyu ve açık renk forma setlerini getirdi mi?", safeRaporDetay?.gelisim_sorular?.forma_setleri, () => {}, 'forma_setleri', false)}
                                    {renderGelisimCheckbox("d) Stadyum WC'leri hijyenik mi? Temizliği yapılmış mı?", safeRaporDetay?.gelisim_sorular?.wc_hijyen, () => {}, 'wc_hijyen', false)}
                                </div>
                            </div>

                            <div className="bg-slate-100 p-2 font-black text-sm mb-2">III) GÜVENLİK KONULARI :</div>
                            <div className="mb-4 text-xs font-medium space-y-2">
                                <div className="flex flex-col border-b border-dashed border-slate-300 pb-2"><span>a) Misafir takım geliş ve gidişleri nasıl sağlandı ?</span><span className="w-full border-b border-dotted border-black mt-1 block py-0.5">{safeRaporDetay?.gelisim_sorular?.misafir_gelis_gidis || ''}</span></div>
                                {renderGelisimCheckbox("b) Her iki takım yöneticilerine soyunma odalarına ve koridorlara girebilecek kişiler konusundaki kısıtlamaları ve akreditasyon kartı mecburiyeti hatırlatıldı mı ?", safeRaporDetay?.gelisim_sorular?.soyunma_odasi_kisitlama, () => {}, 'soyunma_odasi_kisitlama', false)}
                                {renderGelisimCheckbox("c) Misafir takım yöneticileri için tribünde uygun yer ayrıldı mı ?", safeRaporDetay?.gelisim_sorular?.misafir_tribun_yer, () => {}, 'misafir_tribun_yer', false)}
                                <div className="flex items-center gap-2 border-b border-dashed border-slate-300 py-2"><span>d) Müsabakada görevli Resmi Güvenlik sayısı :</span><span className="font-bold border-b border-black w-16 text-center inline-block">{safeRaporDetay?.gelisim_sorular?.guvenlik_sayisi || '-'}</span><span>Kişi</span></div>
                            </div>

                            <div className="bg-slate-100 p-2 font-black text-sm mb-2">IV) İŞLETİMSEL EKSİKLİK :</div>
                            <div className="mb-4 text-xs font-medium space-y-1">
                                <p>Sahadaki eksikliklerin tespit edilerek yazılması,</p>
                                <div className="flex items-center gap-2"><span>1-</span><span className="flex-1 border-b border-dotted border-black min-h-[18px]">{safeRaporDetay?.gelisim_sorular?.isletimsel_1 || ''}</span></div>
                                <div className="flex items-center gap-2"><span>2-</span><span className="flex-1 border-b border-dotted border-black min-h-[18px]">{safeRaporDetay?.gelisim_sorular?.isletimsel_2 || ''}</span></div>
                                <div className="flex items-center gap-2"><span>3-</span><span className="flex-1 border-b border-dotted border-black min-h-[18px]">{safeRaporDetay?.gelisim_sorular?.isletimsel_3 || ''}</span></div>
                            </div>

                            <div className="bg-slate-100 p-2 font-black text-sm mb-2">OLUMLU BULUNMAYAN DİĞER HUSUSLAR :</div>
                            <div className="olay-metni-alani w-full border border-dashed border-black min-h-[50px] p-2 mb-4 text-xs whitespace-pre-wrap">{safeRaporDetay?.gelisim_sorular?.olumsuz_diger || ''}</div>

                            <div className="mb-4 block">
                                <h3 className="font-bold text-xs uppercase mb-1">MÜSABAKA ÖNCESİ, DEVAMI VE BİTİMİNDEKİ OLAYLAR:</h3>
                                <p className="text-[10px] mb-1">(Yönetici, Teknik Adamlar, Futbolcular, Kulüp görevlileri vb. kişilerin eylemleri ayrı ayrı detaylı bir şekilde yazılacaktır.)</p>
                                <div className="olay-metni-alani w-full font-serif text-[13px] leading-relaxed min-h-[160px] border border-slate-400 p-3.5 rounded-md whitespace-pre-wrap break-words">
                                    {birlesikOlayMetni.trim() !== '' ? birlesikOlayMetni : 'Müsabaka olaysız tamamlanmıştır.'}
                                </div>
                            </div>

                            <RenderA4Footer />
                        </div>
                    )}

                    {/* EK RAPORLAR */}
                    {ekRaporlarListesi.map((ekRapor: any, index: number) => {
                        const f1 = ekRaporFotolar[`${ekRapor.id}_1`] || ekRaporFotolar[ekRapor.id] || ekRapor.foto_url_1 || ekRapor.foto_url;
                        const f2 = ekRaporFotolar[`${ekRapor.id}_2`] || ekRapor.foto_url_2;

                        return (
                            <div key={ekRapor.id} className="border-[3px] border-double border-slate-700 p-5 bg-white block relative page-break-before-always">
                                {raporTuru === 'amator' ? (
                                    <div className="flex items-center justify-center gap-4 mb-3 border-b-[3px] border-double border-red-600 pb-2 text-center">
                                        <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF Merkez" className="h-10 md:h-12 w-auto drop-shadow-sm" />
                                        <div className="flex flex-col">
                                            <h2 className="font-extrabold text-base md:text-lg uppercase tracking-widest text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                                            <h3 className="font-bold text-sm md:text-base uppercase text-black">SAHA KOMİSERİ EK RAPOR (EK-{index + 1})</h3>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between mb-3 pb-2 border-b-2 border-slate-800">
                                        <div className="w-1/4 flex justify-start items-center"><img src={GELISIM_SOL_LOGO} crossOrigin="anonymous" alt="TFF Sol" className="h-10 md:h-12 w-auto drop-shadow-sm" /></div>
                                        <div className="text-center flex flex-col items-center justify-center w-2/4">
                                            <h2 className="font-extrabold text-sm md:text-base uppercase tracking-widest text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                                            <h3 className="font-bold text-[10px] md:text-xs uppercase mt-0.5 text-black">SAHA KOMİSERİ EK RAPOR (EK-{index + 1})</h3>
                                        </div>
                                        <div className="w-1/4 flex justify-end items-center"><img src={GELISIM_SAG_LOGO} crossOrigin="anonymous" alt="TFF Sağ" className="h-10 md:h-12 w-auto drop-shadow-sm" /></div>
                                    </div>
                                )}

                                <div className="flex flex-col md:flex-row border border-black text-[10px] md:text-xs font-bold mb-3 bg-slate-50">
                                    <div className="w-full md:w-1/2 md:border-r border-b md:border-b-0 border-black p-1.5 flex gap-2"><span className="text-slate-500">MÜSABAKA:</span> <span className="uppercase truncate text-black">{mac?.ev_sahibi} - {mac?.misafir_takim}</span></div>
                                    <div className="w-full md:w-1/4 md:border-r border-b md:border-b-0 border-black p-1.5 flex gap-2"><span className="text-slate-500">TARİH:</span> <span className="text-black">{guvenliTarih(mac?.tarih)}</span></div>
                                    <div className="w-full md:w-1/4 p-1.5 flex gap-2"><span className="text-slate-500">KOD:</span> <span className="text-black">{formatMacKodu(mac?.mac_kodu)}</span></div>
                                </div>

                                {(f1 || f2) && (
                                    <div className={`grid ${f1 && f2 ? 'grid-cols-2' : 'grid-cols-1'} gap-4 mb-4`}>
                                        {f1 && (
                                            <div className="border border-dashed border-black p-2 h-[380px] flex flex-col items-center justify-center relative bg-slate-50">
                                                <h3 className="font-bold text-[10px] mb-2 absolute top-0 left-0 bg-white px-2 -mt-2 ml-2 text-black border border-slate-300">1. FOTOĞRAFLI KANIT</h3>
                                                <img src={f1 as string} crossOrigin="anonymous" alt="Ek Kanıt 1" className="max-w-full max-h-full h-auto object-contain shadow-sm" />
                                            </div>
                                        )}
                                        {f2 && (
                                            <div className="border border-dashed border-black p-2 h-[380px] flex flex-col items-center justify-center relative bg-slate-50">
                                                <h3 className="font-bold text-[10px] mb-2 absolute top-0 left-0 bg-white px-2 -mt-2 ml-2 text-black border border-slate-300">2. FOTOĞRAFLI KANIT</h3>
                                                <img src={f2 as string} crossOrigin="anonymous" alt="Ek Kanıt 2" className="max-w-full max-h-full h-auto object-contain shadow-sm" />
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="mb-4 block">
                                    <h3 className="font-bold text-[10px] md:text-xs uppercase mb-1 bg-slate-100 p-1.5 border border-slate-300 text-black">OLAY DETAYI VE EK AÇIKLAMA:</h3>
                                    <div className="olay-metni-alani w-full min-h-[140px] p-3 border border-slate-400 whitespace-pre-wrap break-words text-xs text-black leading-relaxed">
                                        {ekRapor.text || ''}
                                    </div>
                                </div>

                                <RenderA4Footer />
                            </div>
                        );
                    })}

                    {/* GELİŞİM LİGİ EK EVRAK SAYFALARI */}
                    {raporTuru === 'gelisim' && Object.keys(gelisimPrintFotolar).length > 0 && (
                        <>
                            {(() => {
                                const ekSayfalar = [];
                                if (gelisimPrintFotolar['gelisim_ev_esame']) ekSayfalar.push({ id: 'ev_esame', url: gelisimPrintFotolar['gelisim_ev_esame'], baslik: 'EV SAHİBİ TAKIM MÜSABAKA ESAME LİSTESİ' });
                                if (gelisimPrintFotolar['gelisim_ev_teknik']) ekSayfalar.push({ id: 'ev_teknik', url: gelisimPrintFotolar['gelisim_ev_teknik'], baslik: 'EV SAHİBİ TAKIM TEKNİK EKİP KADROSU' });
                                if (gelisimPrintFotolar['gelisim_ev_foto']) ekSayfalar.push({ id: 'ev_foto', url: gelisimPrintFotolar['gelisim_ev_foto'], baslik: 'EV SAHİBİ TAKIM FOTOĞRAF ÇEKİM İZNİ' });
                                if (gelisimPrintFotolar['gelisim_ev_yayin']) ekSayfalar.push({ id: 'ev_yayin', url: gelisimPrintFotolar['gelisim_ev_yayin'], baslik: 'EV SAHİBİ TAKIM CANLI YAYIN İZNİ' });

                                if (gelisimPrintFotolar['gelisim_mis_esame']) ekSayfalar.push({ id: 'mis_esame', url: gelisimPrintFotolar['gelisim_mis_esame'], baslik: 'MİSAFİR TAKIM MÜSABAKA ESAME LİSTESİ' });
                                if (gelisimPrintFotolar['gelisim_mis_teknik']) ekSayfalar.push({ id: 'mis_teknik', url: gelisimPrintFotolar['gelisim_mis_teknik'], baslik: 'MİSAFİR TAKIM TEKNİK EKİP KADROSU' });
                                if (gelisimPrintFotolar['gelisim_mis_foto']) ekSayfalar.push({ id: 'mis_foto', url: gelisimPrintFotolar['gelisim_mis_foto'], baslik: 'MİSAFİR TAKIM FOTOĞRAF ÇEKİM İZNİ' });
                                if (gelisimPrintFotolar['gelisim_mis_yayin']) ekSayfalar.push({ id: 'mis_yayin', url: gelisimPrintFotolar['gelisim_mis_yayin'], baslik: 'MİSAFİR TAKIM CANLI YAYIN İZNİ' });

                                return ekSayfalar.map((sayfa) => (
                                    <div key={sayfa.id} className="border-[3px] border-double border-slate-700 p-5 bg-white text-black font-sans mt-8 page-break-before-always block relative">
                                        <RenderA4Header />
                                        <RenderA4MatchInfo isEk={true} />
                                        <RenderTamSayfaResim url={sayfa.url as string} baslik={sayfa.baslik} />
                                        <RenderA4Footer />
                                    </div>
                                ));
                            })()}

                            {(gelisimPrintFotolar['gelisim_saglik'] || gelisimPrintFotolar['gelisim_att'] || gelisimPrintFotolar['gelisim_sedyeci1'] || gelisimPrintFotolar['gelisim_sedyeci2'] || gelisimPrintFotolar['gelisim_saha_gor']) && (
                                <div className="border-[3px] border-double border-slate-700 p-5 bg-white text-black font-sans mt-8 page-break-before-always block">
                                    <RenderA4Header />
                                    <RenderA4MatchInfo isEk={true} />
                                    <h3 className="text-center font-black text-lg tracking-widest uppercase mb-4 py-2 bg-slate-100 border border-slate-300 rounded">SAĞLIK VE SAHA GÖREVLİLERİ KARTLARI</h3>
                                    <div className="grid grid-cols-2 gap-4 content-start">
                                        {gelisimPrintFotolar['gelisim_saglik'] && (
                                            <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                                <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">DOKTOR KARTI</h4>
                                                <img src={gelisimPrintFotolar['gelisim_saglik'] as string} crossOrigin="anonymous" className="max-w-full h-[280px] mx-auto object-contain" />
                                            </div>
                                        )}
                                        {gelisimPrintFotolar['gelisim_att'] && (
                                            <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                                <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">ATT KARTI</h4>
                                                <img src={gelisimPrintFotolar['gelisim_att'] as string} crossOrigin="anonymous" className="max-w-full h-[280px] mx-auto object-contain" />
                                            </div>
                                        )}
                                        {gelisimPrintFotolar['gelisim_sedyeci1'] && (
                                            <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                                <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">1. SEDYECİ KARTI</h4>
                                                <img src={gelisimPrintFotolar['gelisim_sedyeci1'] as string} crossOrigin="anonymous" className="max-w-full h-[280px] mx-auto object-contain" />
                                            </div>
                                        )}
                                        {gelisimPrintFotolar['gelisim_sedyeci2'] && (
                                            <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                                <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">2. SEDYECİ KARTI</h4>
                                                <img src={gelisimPrintFotolar['gelisim_sedyeci2'] as string} crossOrigin="anonymous" className="max-w-full h-[280px] mx-auto object-contain" />
                                            </div>
                                        )}
                                        {gelisimPrintFotolar['gelisim_saha_gor'] && (
                                            <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                                <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">SAHA TANZİM GÖREVLİSİ</h4>
                                                <img src={gelisimPrintFotolar['gelisim_saha_gor'] as string} crossOrigin="anonymous" className="max-w-full h-[280px] mx-auto object-contain" />
                                            </div>
                                        )}
                                    </div>
                                    <RenderA4Footer />
                                </div>
                            )}
                        </>
                    )}
                </div>
            );
        };

  // ==========================================
  // ANA EKRAN YÖNLENDİRİCİSİ (RENDER AKIŞI)
  // ==========================================
        const gercekAktifEkran = zorunluMazeret ? 'mazeretBildir' : aktifEkran;
        let ekranIcerigi = null;

        if (gercekAktifEkran === 'mazeretBildir') {
            const pencereNormalAcik = isMazeretWindowOpen(aktifSehir);
            const testModuAktif = !pencereNormalAcik && isOnderMazeretTestYetkili && onderMazeretTestAcik;
            const mazeretEkraniAcik = pencereNormalAcik || testModuAktif;
            const aktifHedefHafta = mazeretHedefHaftaHesapla(aktifSehir, globalAktifHaftaNo);
            const gelecek16Hafta = Array.from({ length: 16 }, (_, idx) => aktifHedefHafta + idx);
            const subeGorunenAd = turkceBuyukHarf(seciliKomiser?.sehir || (aktifSehir === 'genelmerkez' ? 'İZMİR' : aktifSehir) || 'İZMİR');

            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    {renderOrtakHeader(!zorunluMazeret)}
                    {mazeretKaydedildi ? (
                        <div className="flex-1 flex items-center justify-center p-4">
                            <div className="bg-emerald-50 border-2 border-emerald-500 text-emerald-800 p-8 md:p-10 rounded-2xl text-center shadow-xl animate-fade-in-up max-w-md w-full">
                                <span className="text-6xl md:text-7xl block mb-5 drop-shadow-md">✅</span>
                                <h3 className="text-xl md:text-2xl font-black tracking-widest mb-3 text-emerald-900">BAŞARILI!</h3>
                                <p className="font-bold text-sm md:text-base leading-relaxed">
                                    Müsaitlik / Mazeret bildiriminiz {subeGorunenAd} Şube Yönetimine başarıyla iletilmiştir.
                                </p>
                                <div className="mt-6 flex justify-center">
                                    <div className="w-8 h-8 border-4 border-emerald-300 border-t-emerald-700 rounded-full animate-spin"></div>
                                </div>
                                <p className="text-[10px] md:text-xs mt-3 text-emerald-600 font-bold tracking-widest">Sisteme Yönlendiriliyorsunuz...</p>
                            </div>
                        </div>
                    ) : !mazeretEkraniAcik ? (
                        // 🔥 BEKLEME EKRANI (DİĞER KOMİSERLER PAZAR 21:00'A KADAR BURAYI GÖRÜR, SADECE ÖNDER ASLAN TEST BUTONUNU GÖRÜR) 🔥
                        <div className="flex-1 flex items-center justify-center p-4">
                            <div className="bg-white border-2 border-slate-200 p-8 md:p-10 rounded-2xl text-center shadow-xl animate-fade-in-up max-w-lg w-full relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-blue-600"></div>
                                <span className="text-6xl md:text-7xl block mb-5 drop-shadow-md">⏳</span>
                                <h3 className="text-xl md:text-2xl font-black tracking-widest mb-4 text-slate-800 uppercase">MAZERET BİLDİRİM SİSTEMİ</h3>

                                {(() => {
                                    const now = new Date();
                                    const day = now.getDay();

                                    const nextSunday = new Date(now);
                                    if (day !== 0) nextSunday.setDate(now.getDate() + (7 - day));

                                    const hedefCuma = new Date(nextSunday);
                                    hedefCuma.setDate(nextSunday.getDate() + 5);
                                    const hedefHafta = haftaNoHesapla(hedefCuma.getTime());

                                    const kapanisGunu = new Date(nextSunday);
                                    kapanisGunu.setDate(nextSunday.getDate() + (aktifSehir === 'kocaeli' ? 1 : 2));

                                    const kilitGunu = new Date(nextSunday);
                                    kilitGunu.setDate(nextSunday.getDate() + (aktifSehir === 'kocaeli' ? 2 : 3));

                                    const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
                                    const pazarStr = `${nextSunday.getDate()} ${aylar[nextSunday.getMonth()]} Pazar`;
                                    const kapanisStr = `${kapanisGunu.getDate()} ${aylar[kapanisGunu.getMonth()]} ${aktifSehir === 'kocaeli' ? 'Pazartesi' : 'Salı'}`;
                                    const kilitStr = `${kilitGunu.getDate()} ${aylar[kilitGunu.getMonth()]} ${aktifSehir === 'kocaeli' ? 'Salı' : 'Çarşamba'}`;
                                    const baskanAdi = aktifSehir === 'kocaeli' ? 'Süleyman Karadaş' : 'Servet Kaya';

                                    return (
                                        <div className="text-sm md:text-base font-medium text-slate-600 leading-relaxed text-left space-y-4">
                                            {aktifUzunMazeretHaftalari.length > 0 && (
                                                <div className="bg-purple-50 border-2 border-purple-300 p-4 rounded-xl text-purple-950">
                                                    <div className="font-black text-xs tracking-wider uppercase text-purple-800 mb-1">
                                                        🗓️ KAYITLI UZUN SÜRELİ MAZERETİNİZ AKTİFTİR
                                                    </div>
                                                    <p className="text-xs font-bold text-purple-900">
                                                        {mevcutMazeret?.detaylar?.uzunMod === 'suresiz'
                                                            ? 'İkinci bir bildirime kadar mazeret kaydınız sistemde işlidir. Pazar akşamları tekrar giriş yapmanıza gerek yoktur.'
                                                            : `${aktifUzunMazeretHaftalari[0]}. Hafta - ${aktifUzunMazeretHaftalari[aktifUzunMazeretHaftalari.length - 1]}. Hafta arası (${aktifUzunMazeretHaftalari.length} hafta) mazeret kaydınız sistemde işlidir.`}
                                                    </p>
                                                </div>
                                            )}

                                            <p className="bg-blue-50 p-4 rounded-xl border border-blue-100 text-blue-900 font-bold text-center">
                                                {hedefHafta}. Hafta ({getHaftaTarihAraligi(hedefHafta)}) programı için mazeret bildirimi <br />
                                                <span className="text-lg text-blue-700">{pazarStr} saat 21:00&apos;da</span>
                                                <br /> aktif olacaktır.
                                            </p>
                                            <p>
                                                Sistem <strong>{kapanisStr} saat 23:59&apos;a kadar</strong> açık kalacaktır. Bu süre içerisinde haftalık veya uzun süreli müsaitlik/mazeret durumunuzu güncelleyebilirsiniz.
                                            </p>
                                            <div className="bg-red-50 p-4 rounded-xl border border-red-100 mt-4">
                                                <h4 className="font-black text-red-800 text-xs tracking-widest uppercase mb-1">⚠️ Önemli Bilgilendirme</h4>
                                                <p className="text-red-700 text-xs leading-relaxed font-bold">
                                                    {kilitStr} saat 00:00&apos;dan itibaren sistem otomatik olarak kilitlenecektir. Bu tarihten sonra yaşanacak acil durumlar için Başkan <u>{baskanAdi}</u> ile iletişime geçmeniz gerekecektir.
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* 🧪 SADECE ÖNDER ASLAN (35262735 / SÜPER ADMİN) İÇİN GÖRÜNEN ÖZEL TEST BUTONU */}
                                {isOnderMazeretTestYetkili && (
                                    <div className="mt-6 p-4 bg-indigo-950 border-2 border-indigo-500 rounded-xl text-left shadow-lg">
                                        <div className="text-[10px] font-black text-indigo-300 tracking-widest uppercase mb-1">
                                            🔒 SADECE ÖNDER ASLAN (SÜPER ADMİN) ÖZEL YETKİSİ
                                        </div>
                                        <p className="text-xs text-slate-300 font-medium mb-3">
                                            Diğer saha komiserleri Pazar 21:00&apos;a kadar bu bekleme ekranını görür. Pazar akşamı açılacak yeni Uzun Süreli Mazeret ekranını şimdi test etmek için aşağıdaki butona dokunun:
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setOnderMazeretTestAcik(true)}
                                            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-black py-3.5 px-4 rounded-xl text-xs tracking-widest shadow-md transition-all flex items-center justify-center gap-2 border border-indigo-400"
                                        >
                                            <span>🧪</span> PAZAR 21:00 EKRANINI ŞİMDİ AÇ VE TEST ET
                                        </button>
                                    </div>
                                )}

                                <button onClick={() => setAktifEkran('dashboard')} className="w-full mt-5 bg-slate-800 hover:bg-slate-900 text-white font-black py-4 rounded-xl shadow-md tracking-widest transition-transform hover:scale-[1.02] flex items-center justify-center gap-2">
                                    <span>🔙</span> ANA EKRANA DÖN
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                            <div className="bg-white rounded-2xl shadow-sm p-5 md:p-8 border border-slate-200">
                                {/* ÖNDER ASLAN TEST MODU ÜST BANDI */}
                                {testModuAktif && (
                                    <div className="mb-6 bg-indigo-950 text-white p-4 rounded-xl border-2 border-indigo-500 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                                        <div className="text-left">
                                            <div className="text-xs font-black text-indigo-300 tracking-widest uppercase">
                                                🧪 ÖNDER ASLAN TEST &amp; ÖNİZLEME MODU AKTİF
                                            </div>
                                            <p className="text-[11px] text-slate-300 font-bold mt-0.5">
                                                Şu an Pazar 21:00&apos;da tüm saha komiserlerine açılacak olan {aktifHedefHafta}. Hafta ekranını test ediyorsunuz.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setOnderMazeretTestAcik(false)}
                                            className="bg-slate-800 hover:bg-slate-700 text-indigo-200 border border-indigo-400/50 px-3.5 py-2 rounded-lg text-[10px] font-black tracking-wider shrink-0"
                                        >
                                            ✕ TEST MODUNU KAPAT
                                        </button>
                                    </div>
                                )}

                                {zorunluMazeret && (
                                    <div className="bg-red-600 text-white p-6 md:p-8 mb-8 rounded-2xl shadow-[0_0_30px_rgba(220,38,38,0.6)] border-4 border-red-800 text-center animate-pulse relative overflow-hidden">
                                        <div className="absolute -top-10 -right-10 text-9xl opacity-20">🚨</div>
                                        <span className="text-6xl md:text-7xl block mb-4 drop-shadow-lg">🛑</span>
                                        <h2 className="text-2xl md:text-4xl font-black tracking-widest uppercase mb-3 drop-shadow-md">SİSTEM KİLİTLİ!</h2>
                                        <h3 className="text-lg md:text-xl font-bold tracking-wider text-red-200 mb-4">GÖREV İÇİN MAZERET BİLDİRİMİ ZORUNLUDUR</h3>
                                        <div className="bg-red-900/50 p-4 rounded-xl border border-red-500/50">
                                            <p className="font-bold text-sm md:text-base leading-relaxed text-white mb-2">
                                                Sisteme giriş yapabilmek ve görev kartlarınızı görebilmek için önümüzdeki haftanın müsaitlik/mazeret durumunu bildirmeniz <u>mecburidir.</u>
                                            </p>
                                            <p className="text-[11px] md:text-xs font-bold text-red-300 tracking-widest uppercase">
                                                (Ameliyat, sağlık raporu veya uzun süreli şehir/yurt dışı durumunuz varsa aşağıdaki &quot;Uzun Süreli / Çoklu Hafta Mazereti&quot; seçeneğini kullanarak her hafta giriş yapma zorunluluğundan muaf olabilirsiniz.)
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="text-center md:text-left border-b border-slate-100 pb-4 mb-6">
                                    <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">MÜSAİTLİK VE MAZERET BİLDİRİMİ</h2>
                                    <p className="text-sm md:text-base font-bold text-slate-500 mt-2">
                                        Önümüzdeki <span className="text-blue-700 font-black">{aktifHedefHafta}. Hafta ({getHaftaTarihAraligi(aktifHedefHafta)})</span> veya uzun süreli dönem için görev alma durumunuzu belirtiniz.
                                    </p>
                                </div>

                                {/* OKUMA (ÖZET) MODU */}
                                {mevcutMazeret && !mazeretDuzenleModu ? (
                                    <div className="animate-fade-in-up">
                                        <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-6 md:p-8 text-center shadow-inner mb-6 relative overflow-hidden">
                                            <div className={`absolute top-0 left-0 w-full h-1.5 ${mevcutMazeret.detaylar?.mod === 'uzun_sureli' ? 'bg-purple-600' : 'bg-blue-500'}`}></div>
                                            <span className="text-5xl block mb-4">{mevcutMazeret.detaylar?.mod === 'uzun_sureli' ? '🗓️' : '📋'}</span>
                                            <h3 className="text-lg font-black text-slate-800 uppercase tracking-widest mb-4">KAYITLI BİLDİRİMİNİZ</h3>

                                            {mevcutMazeret.detaylar?.mod === 'uzun_sureli' && (
                                                <div className="flex flex-col items-center gap-3">
                                                    <div className="inline-block bg-purple-100 text-purple-900 font-black text-sm md:text-base px-5 py-3 rounded-xl border-2 border-purple-300 shadow-sm">
                                                        {mevcutMazeret.detaylar?.uzunMod === 'suresiz'
                                                            ? '🛑 İKİNCİ BİR BİLDİRİME KADAR MAZERETLİ'
                                                            : `🗓️ ÇOKLU HAFTA MAZERETLİ (${aktifUzunMazeretHaftalari.length || mevcutMazeret.detaylar?.toplamHafta || 1} HAFTA)`}
                                                    </div>
                                                    <span className="bg-slate-800 text-amber-300 text-xs font-black px-3.5 py-1.5 rounded-lg">
                                                        {uzunMazeretNedenEtiketi(mevcutMazeret.detaylar?.neden)}
                                                    </span>

                                                    {mevcutMazeret.detaylar?.uzunMod !== 'suresiz' && aktifUzunMazeretHaftalari.length > 0 && (
                                                        <div className="w-full max-w-md bg-white border border-purple-200 rounded-xl p-3 text-left mt-1 max-h-44 overflow-y-auto">
                                                            <div className="text-[10px] font-black text-purple-700 uppercase tracking-wider mb-1.5">
                                                                KAPSANAN MAZERETLİ HAFTALARINIZ:
                                                            </div>
                                                            <div className="space-y-1">
                                                                {aktifUzunMazeretHaftalari.map((hNo) => (
                                                                    <div key={`ozet-h-${hNo}`} className="text-xs font-bold text-slate-700 flex items-center justify-between border-b border-slate-100 pb-1 last:border-b-0">
                                                                        <span className="font-black text-purple-900">{hNo}. HAFTA</span>
                                                                        <span className="text-[11px] text-slate-500">{getHaftaTarihAraligi(hNo)}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <p className="text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-xl max-w-md">
                                                        ✓ Bu dönem boyunca her hafta tekrar sisteme girme zorunluluğunuz yoktur. Erken iyileşme veya dönüş durumunda aşağıdaki yeşil butonla göreve dönebilirsiniz.
                                                    </p>
                                                </div>
                                            )}

                                            {mevcutMazeret.detaylar?.mod === 'yok' && (
                                                <div className="inline-block bg-red-100 text-red-800 font-black text-lg px-6 py-3 rounded-xl border border-red-200 shadow-sm">
                                                    ⛔ SADECE BU HAFTA ({aktifHedefHafta}. HAFTA) MAZERETLİ
                                                </div>
                                            )}

                                            {mevcutMazeret.detaylar?.mod === 'full' && (
                                                <div className="flex flex-col items-center gap-2">
                                                    <div className="inline-block bg-blue-100 text-blue-800 font-black text-lg px-6 py-3 rounded-xl border border-blue-200 shadow-sm">
                                                        ✅ TÜM HAFTA MÜSAİT ({aktifHedefHafta}. HAFTA)
                                                    </div>
                                                    <div className="flex gap-2 mt-2">
                                                        {mevcutMazeret.detaylar.genelMerkez && <span className="bg-slate-800 text-white text-xs font-bold px-3 py-1 rounded">MERKEZ</span>}
                                                        {mevcutMazeret.detaylar.genelDeplasman && <span className="bg-slate-800 text-white text-xs font-bold px-3 py-1 rounded">DEPLASMAN</span>}
                                                    </div>
                                                </div>
                                            )}

                                            {mevcutMazeret.detaylar?.mod === 'secmeli' && (
                                                <div className="flex flex-col items-center gap-3">
                                                    <div className="inline-block bg-amber-100 text-amber-800 font-black text-lg px-6 py-3 rounded-xl border border-amber-200 shadow-sm">
                                                        📅 KISMİ (SEÇMELİ) MÜSAİT ({aktifHedefHafta}. HAFTA)
                                                    </div>
                                                    <p className="text-xs text-slate-500 font-bold max-w-sm mx-auto">Sadece seçtiğiniz gün ve saat dilimlerinde görev alacaksınız.</p>
                                                </div>
                                            )}

                                            {mevcutMazeret.aciklama && (
                                                <div className="mt-6 bg-white border border-slate-200 p-4 rounded-lg text-left shadow-sm">
                                                    <span className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Mazeret / Sistem Notunuz:</span>
                                                    <p className="text-sm font-medium text-slate-700 italic">&quot;{mevcutMazeret.aciklama}&quot;</p>
                                                </div>
                                            )}
                                        </div>

                                        {mevcutMazeret.detaylar?.mod === 'uzun_sureli' && (
                                            <button
                                                type="button"
                                                disabled={mazeretKaydediliyor}
                                                onClick={uzunSureliMazeretiSonlandir}
                                                className="w-full mb-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 px-5 rounded-xl shadow-md tracking-wider transition-all flex items-center justify-center gap-2 text-xs md:text-sm"
                                            >
                                                <span className="text-lg">🟢</span> GÖREVE DÖNÜYORUM (UZUN SÜRELİ MAZERETİMİ SONLANDIR)
                                            </button>
                                        )}

                                        <div className="flex flex-col sm:flex-row gap-4">
                                            <button onClick={mazeretiGuncellemeyeBasla} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black py-4 rounded-xl shadow-md tracking-widest transition-transform hover:-translate-y-0.5 flex items-center justify-center gap-2 text-sm">
                                                <span className="text-xl">✏️</span> BİLGİLERİMİ / HAFTALARI GÜNCELLE
                                            </button>
                                            <button onClick={mazeretiSifirla} className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black py-4 rounded-xl shadow-sm tracking-widest transition-colors flex items-center justify-center gap-2 text-sm border border-slate-300">
                                                <span className="text-xl">🔄</span> FORMU SIFIRLA
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    /* DÜZENLEME MODU VEYA İLK GİRİŞ */
                                    <div className="animate-fade-in-down">
                                        <div className="space-y-3.5 mb-7">
                                            <button
                                                type="button"
                                                onClick={() => { setMazeretTipi('yok'); setKompleYokum(true); }}
                                                className={`w-full p-5 rounded-xl border-2 font-black text-left tracking-wide transition-all ${mazeretTipi === 'yok' ? 'border-red-500 bg-red-50 text-red-900 shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}
                                            >
                                                <span className="text-xl mr-2">⛔</span> BU HAFTA MAZERETLİYİM (SADECE {aktifHedefHafta}. HAFTA GÖREV İSTEMİYORUM)
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => { setMazeretTipi('full'); setKompleYokum(false); }}
                                                className={`w-full p-5 rounded-xl border-2 font-black text-left tracking-wide transition-all ${mazeretTipi === 'full' ? 'border-blue-500 bg-blue-50 text-blue-900 shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}
                                            >
                                                <span className="text-xl mr-2">✅</span> TÜM HAFTA MÜSAİTİM (MERKEZ / DEPLASMAN UYAR)
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => { setMazeretTipi('secmeli'); setKompleYokum(false); }}
                                                className={`w-full p-5 rounded-xl border-2 font-black text-left tracking-wide transition-all ${mazeretTipi === 'secmeli' ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}
                                            >
                                                <span className="text-xl mr-2">📅</span> SADECE SEÇTİĞİM GÜNLER VE SAATLER MÜSAİTİM
                                            </button>

                                            {/* 🔥 YENİ 4. SEÇENEK: UZUN SÜRELİ / ÇOKLU HAFTA MAZERETİ 🔥 */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setMazeretTipi('uzun_sureli');
                                                    setKompleYokum(true);
                                                    if (seciliUzunHaftalar.length === 0) {
                                                        setSeciliUzunHaftalar([aktifHedefHafta, aktifHedefHafta + 1, aktifHedefHafta + 2, aktifHedefHafta + 3]);
                                                    }
                                                }}
                                                className={`w-full p-5 rounded-xl border-2 font-black text-left tracking-wide transition-all ${
                                                    mazeretTipi === 'uzun_sureli'
                                                        ? 'border-purple-600 bg-purple-50 text-purple-950 shadow-md ring-2 ring-purple-300'
                                                        : 'border-purple-200 bg-purple-50/30 text-purple-900 hover:border-purple-400 hover:bg-purple-50/70'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <span className="text-xl mr-2">🗓️</span>
                                                        <span>UZUN SÜRELİ / ÇOKLU HAFTA MAZERETİ</span>
                                                        <span className="block text-[11px] font-bold text-purple-700 mt-1">
                                                            Sağlık / Ameliyat, Yurt Dışı, Seyahat veya İkinci Bir Bildirime Kadar Görev Alamama Durumu
                                                        </span>
                                                    </div>
                                                    <span className="bg-purple-700 text-white text-[9px] font-black px-2.5 py-1 rounded-full shrink-0">
                                                        YENİ
                                                    </span>
                                                </div>
                                            </button>
                                        </div>

                                        {mazeretTipi === 'full' && (
                                            <div className="bg-blue-50 p-6 rounded-xl mb-8 border border-blue-200 animate-fade-in-down shadow-sm">
                                                <h4 className="font-black text-blue-900 mb-4 text-sm tracking-widest">HANGİ BÖLGELERDE GÖREV ALABİLİRSİNİZ?</h4>
                                                <div className="flex gap-6">
                                                    <label className="flex items-center gap-3 cursor-pointer">
                                                        <input type="checkbox" checked={genelMerkez} onChange={(e: any) => setGenelMerkez(e.target.checked)} className="w-6 h-6 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" />
                                                        <span className="font-bold text-slate-800 text-base">MERKEZ</span>
                                                    </label>
                                                    <label className="flex items-center gap-3 cursor-pointer">
                                                        <input type="checkbox" checked={genelDeplasman} onChange={(e: any) => setGenelDeplasman(e.target.checked)} className="w-6 h-6 text-blue-600 rounded focus:ring-blue-500 cursor-pointer" />
                                                        <span className="font-bold text-slate-800 text-base">DEPLASMAN</span>
                                                    </label>
                                                </div>
                                            </div>
                                        )}

                                        {mazeretTipi === 'secmeli' && (
                                            <div className="mb-8 animate-fade-in-down space-y-3">
                                                <h4 className="font-black text-slate-700 mb-4 text-sm tracking-widest px-2">MÜSAİT OLDUĞUNUZ GÜNLERİ SEÇİNİZ</h4>
                                                {renderGunSatiri('cuma', `${getGunTarihi(aktifHedefHafta, 0)} CUMA`)}
                                                {renderGunSatiri('cumartesi', `${getGunTarihi(aktifHedefHafta, 1)} CUMARTESİ`)}
                                                {renderGunSatiri('pazar', `${getGunTarihi(aktifHedefHafta, 2)} PAZAR`)}
                                                {renderGunSatiri('pazartesi', `${getGunTarihi(aktifHedefHafta, 3)} PAZARTESİ`)}
                                                {renderGunSatiri('sali', `${getGunTarihi(aktifHedefHafta, 4)} SALI`)}
                                                {renderGunSatiri('carsamba', `${getGunTarihi(aktifHedefHafta, 5)} ÇARŞAMBA`)}
                                                {renderGunSatiri('persembe', `${getGunTarihi(aktifHedefHafta, 6)} PERŞEMBE`)}
                                            </div>
                                        )}

                                        {/* 🔥 UZUN SÜRELİ / ÇOKLU HAFTA DETAY PANELİ 🔥 */}
                                        {mazeretTipi === 'uzun_sureli' && (
                                            <div className="mb-8 bg-slate-950 text-white rounded-2xl p-4 md:p-6 border-2 border-purple-500 shadow-xl space-y-6 animate-fade-in-down">
                                                {/* 1. MAZERET NEDENİ */}
                                                <div>
                                                    <label className="block text-[11px] font-black text-purple-300 tracking-widest uppercase mb-2.5">
                                                        1. UZUN SÜRELİ MAZERET NEDENİNİZİ SEÇİNİZ
                                                    </label>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                        {[
                                                            { id: 'saglik', label: '🏥 SAĞLIK / AMELİYAT / RAPOR' },
                                                            { id: 'sehir_disi', label: '✈️ ŞEHİR DIŞI / YURT DIŞI / SEYAHAT' },
                                                            { id: 'is_gorev', label: '💼 İŞ / RESMİ GÖREV' },
                                                            { id: 'diger', label: '📌 DİĞER UZUN SÜRELİ MAZERET' }
                                                        ].map((n) => (
                                                            <button
                                                                key={n.id}
                                                                type="button"
                                                                onClick={() => setUzunMazeretNedeni(n.id as any)}
                                                                className={`py-3.5 px-3.5 rounded-xl font-black text-xs text-left border-2 transition-all ${
                                                                    uzunMazeretNedeni === n.id
                                                                        ? 'bg-purple-600 border-purple-300 text-white shadow-md'
                                                                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                                                                }`}
                                                            >
                                                                {n.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                {/* 2. SÜRE TİPİ SEÇİMİ */}
                                                <div>
                                                    <label className="block text-[11px] font-black text-purple-300 tracking-widest uppercase mb-2.5">
                                                        2. MAZERET SÜRESİNİ BELİRLEYİNİZ
                                                    </label>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setUzunMazeretModu('hafta_secimli')}
                                                            className={`p-4 rounded-xl border-2 text-left transition-all ${
                                                                uzunMazeretModu === 'hafta_secimli'
                                                                    ? 'bg-blue-600 border-blue-300 text-white shadow-md'
                                                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                                            }`}
                                                        >
                                                            <div className="font-black text-xs md:text-sm">📅 HAFTA &amp; TARİH SEÇEREK</div>
                                                            <div className="text-[10px] font-bold opacity-85 mt-1">
                                                                Hangi haftalarda görev alamayacağınızı tarih aralıklarıyla işaretleyin.
                                                            </div>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => setUzunMazeretModu('suresiz')}
                                                            className={`p-4 rounded-xl border-2 text-left transition-all ${
                                                                uzunMazeretModu === 'suresiz'
                                                                    ? 'bg-red-600 border-red-300 text-white shadow-md'
                                                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                                            }`}
                                                        >
                                                            <div className="font-black text-xs md:text-sm">🛑 İKİNCİ BİR BİLDİRİME KADAR</div>
                                                            <div className="text-[10px] font-bold opacity-85 mt-1">
                                                                Dönüş tarihiniz belirsizse seçin; siz sonlandırana kadar görev yazılmaz.
                                                            </div>
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* HAFTA SEÇİMLİ LİSTE VEYA SÜRESİZ BİLGİ KUTUSU */}
                                                {uzunMazeretModu === 'hafta_secimli' ? (
                                                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
                                                            <span className="text-[11px] font-black text-amber-300">
                                                                HIZLI SÜRE SEÇİMİ ({seciliUzunHaftalar.filter((h) => h >= aktifHedefHafta).length} Hafta Seçili):
                                                            </span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {[
                                                                    { adet: 2, etiket: '2 Hafta' },
                                                                    { adet: 4, etiket: '1 Ay (4 Hafta)' },
                                                                    { adet: 8, etiket: '2 Ay (8 Hafta)' },
                                                                    { adet: 12, etiket: '3 Ay (12 Hafta)' }
                                                                ].map((kisa) => (
                                                                    <button
                                                                        key={`kisa-${kisa.adet}`}
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setSeciliUzunHaftalar(
                                                                                Array.from({ length: kisa.adet }, (_, idx) => aktifHedefHafta + idx)
                                                                            )
                                                                        }
                                                                        className="bg-slate-800 hover:bg-purple-600 text-white text-[10px] font-black px-2.5 py-1.5 rounded-lg border border-slate-700 transition-colors"
                                                                    >
                                                                        {kisa.etiket}
                                                                    </button>
                                                                ))}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSeciliUzunHaftalar([])}
                                                                    className="bg-red-950 hover:bg-red-800 text-red-300 text-[10px] font-black px-2.5 py-1.5 rounded-lg border border-red-900"
                                                                >
                                                                    Temizle
                                                                </button>
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                                                            {gelecek16Hafta.map((hNo) => {
                                                                const seciliMi = seciliUzunHaftalar.includes(hNo);
                                                                return (
                                                                    <button
                                                                        key={`uh-${hNo}`}
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setSeciliUzunHaftalar((prev) =>
                                                                                prev.includes(hNo)
                                                                                    ? prev.filter((x) => x !== hNo)
                                                                                    : [...prev, hNo].sort((a, b) => a - b)
                                                                            );
                                                                        }}
                                                                        className={`p-3 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition-all ${
                                                                            seciliMi
                                                                                ? 'bg-purple-950/90 border-purple-400 text-white shadow'
                                                                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                                                                        }`}
                                                                    >
                                                                        <div className="min-w-0">
                                                                            <div className={`text-xs font-black ${seciliMi ? 'text-purple-200' : 'text-slate-300'}`}>
                                                                                {hNo}. HAFTA PROGRAMI
                                                                            </div>
                                                                            <div className="text-[11px] font-bold truncate mt-0.5 text-slate-400">
                                                                                {getHaftaTarihAraligi(hNo)}
                                                                            </div>
                                                                        </div>
                                                                        <span
                                                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                                                                                seciliMi
                                                                                    ? 'bg-purple-500 text-white'
                                                                                    : 'bg-slate-800 text-slate-500'
                                                                            }`}
                                                                        >
                                                                            {seciliMi ? '✓ YOKUM' : 'SEÇ'}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="bg-red-950/50 border border-red-500/60 rounded-xl p-4 text-xs leading-relaxed text-red-100 font-bold">
                                                        🛑 <strong>İKİNCİ BİR BİLDİRİME KADAR GÖREV ALAMAMA MODU SEÇİLDİ:</strong>
                                                        <br />
                                                        <span className="text-slate-200 font-medium block mt-1">
                                                            {aktifHedefHafta}. Hafta ({getHaftaTarihAraligi(aktifHedefHafta)}) itibarıyla sezon boyunca otomatik mazeretli sayılacaksınız. Pazar akşamları sisteme girme zorunluluğunuz olmayacaktır. Sağlığınız veya durumunuz düzeldiğinde bu ekrandan tek tuşla mazeretinizi sonlandırıp tekrar görev alabilirsiniz.
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <div className="mb-8">
                                            <label className="block text-xs font-black text-slate-600 tracking-widest mb-2">
                                                {mazeretTipi === 'uzun_sureli'
                                                    ? 'MAZERET AÇIKLAMASI (UZUN SÜRELİ BİLDİRİMDE ZORUNLUDUR *)'
                                                    : 'SİSTEM NOTU (OPSİYONEL)'}
                                            </label>
                                            <textarea
                                                value={mazeretNotu}
                                                onChange={(e: any) => setMazeretNotu(e.target.value)}
                                                className={`w-full p-4 border-2 rounded-xl focus:outline-none min-h-[115px] font-medium text-sm text-slate-800 transition-colors ${
                                                    mazeretTipi === 'uzun_sureli' && mazeretNotu.trim().length < 3
                                                        ? 'border-purple-400 bg-purple-50/40 focus:border-purple-600'
                                                        : 'border-slate-200 bg-slate-50 focus:border-blue-500'
                                                }`}
                                                placeholder={
                                                    mazeretTipi === 'uzun_sureli'
                                                        ? 'Şube Yönetimine bilgi için mazeretinizi kısaca belirtiniz (Örn: Diz ameliyatı nedeniyle istirahatliyim / Yurt dışında olacağım)...'
                                                        : 'Varsa şube yönetimine iletmek istediğiniz özel bir not...'
                                                }
                                            ></textarea>
                                        </div>

                                        <div className="flex gap-3">
                                            {mevcutMazeret && (
                                                <button onClick={() => setMazeretDuzenleModu(false)} className="w-1/3 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black py-5 rounded-xl shadow-sm tracking-widest transition-colors text-xs border border-slate-300">
                                                    İPTAL
                                                </button>
                                            )}
                                            <button
                                                onClick={mazeretKaydet}
                                                disabled={mazeretKaydediliyor || (!mazeretTipi && !kompleYokum)}
                                                className={`${mevcutMazeret ? 'w-2/3' : 'w-full'} bg-slate-800 hover:bg-slate-900 disabled:opacity-50 disabled:hover:bg-slate-800 text-white font-black py-5 rounded-xl shadow-md tracking-widest transition-transform hover:-translate-y-0.5 flex items-center justify-center gap-2`}
                                            >
                                                {mazeretKaydediliyor ? '⚙️ İŞLENİYOR...' : (mevcutMazeret ? '💾 GÜNCELLE' : '🚀 BİLDİRİMİ GÖNDER')}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </main>
            );
        } else if (gercekAktifEkran === 'giris') {
            // 🔥 SADECE GİRİŞ KAPISI İÇİN ORTAK DERNEK LOGOSU 🔥
            const girisLogo = '/icon-512.png';

            // 🔥 AKILLI ŞUBE TABELASI (Adresten Şehri Bulur) 🔥
            const domain = typeof window !== 'undefined' ? window.location.hostname : '';
            let altSubeIsmi = '';
            if (domain.includes('izmir') || domain.includes('tfskdizmirsube')) altSubeIsmi = 'İZMİR ŞUBESİ';
            else if (domain.includes('kocaeli')) altSubeIsmi = 'KOCAELİ ŞUBESİ';
            else if (domain.includes('yalova')) altSubeIsmi = 'YALOVA ŞUBESİ';
            else if (domain.includes('hatay')) altSubeIsmi = 'HATAY ŞUBESİ';

            ekranIcerigi = (
                <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4 font-sans relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-[#dc2626] to-[#b91c1c] rounded-b-[50%] scale-150 transform -translate-y-1/4 shadow-2xl opacity-90"></div>

                    <div className="bg-white p-8 md:p-10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] max-w-sm w-full text-center relative z-10 border border-slate-100">

                        {/* 🔥 BÜYÜTÜLMÜŞ VE KULAKLARI KURTARILMIŞ ORTAK LOGO ALANI 🔥 */}
                        <div className="flex justify-center mb-5">
                            {/* Yuvarlağı w-32 h-32 yaptık, yukarıya doğru -mt-20 çektik, iç boşluğu p-3 yaptık */}
                            <div className="w-32 h-32 bg-white rounded-full p-3 shadow-lg border-4 border-slate-100 -mt-20 flex items-center justify-center relative">
                                <img src={girisLogo} crossOrigin="anonymous" alt="TFSKD Logo" className="w-full h-full object-contain" />
                            </div>
                        </div>

                        {/* 🔥 YENİ TEMİZ BAŞLIKLAR VE DİNAMİK ŞUBE İSMİ 🔥 */}
                        <div className="flex flex-col items-center justify-center mb-8 w-full">
                            <h1 className="text-[17px] md:text-[19px] font-black tracking-wider text-black leading-snug text-center mb-1.5 drop-shadow-sm">
                                TÜRKİYE FUTBOL SAHA KOMİSERLERİ DERNEĞİ
                            </h1>
                            <h3 className="text-[14px] font-bold text-red-600 tracking-widest text-center mt-1">
                                SAHA OPERASYON MERKEZİ
                            </h3>
                            {/* EĞER LİNKTE İL ADI VARSA BURADA ŞUBE TABELASI ÇIKAR */}
                            {altSubeIsmi && (
                                <h4 className="text-[13px] font-black text-slate-700 tracking-widest text-center mt-3 bg-slate-100 px-4 py-1.5 rounded border border-slate-200 shadow-inner">
                                    {altSubeIsmi}
                                </h4>
                            )}
                        </div>

                        <form onSubmit={girisYap} className="space-y-5">
                            <div>
                                {/* SİCİL NO - Hane sınırı ve ek uyarılar kaldırıldı */}
                                <input type="text" placeholder="Sicil No" value={kullaniciIdInput} onChange={(e: any) => setKullaniciIdInput(e.target.value)} onKeyDown={enterTusuKontrol} className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-3.5 text-center text-slate-800 font-black tracking-[0.2em] text-lg focus:outline-none focus:border-red-500 focus:bg-white transition-all shadow-inner" required />
                            </div>
                            <div>
                                {/* ŞİFRE - maxLength kısıtlaması kaldırıldı */}
                                <input type="password" placeholder="Şifre" value={sifreInput} onChange={(e: any) => setSifreInput(e.target.value)} onKeyDown={enterTusuKontrol} className="w-full bg-slate-50 border-2 border-slate-200 rounded-xl px-4 py-3.5 text-center text-slate-800 font-black tracking-[0.5em] text-lg focus:outline-none focus:border-red-500 focus:bg-white transition-all shadow-inner" required />
                            </div>

                            {girisHatasi && <p className="text-red-500 text-xs font-bold text-center bg-red-50 p-2 rounded-lg border border-red-100 animate-fade-in-down">{girisHatasi}</p>}

                            <button type="submit" disabled={girisYukleniyor} className="w-full bg-[#dc2626] hover:bg-[#b91c1c] text-white font-black py-4 rounded-xl tracking-widest shadow-[0_8px_20px_rgba(220,38,38,0.3)] transition-all disabled:opacity-50 hover:-translate-y-0.5 mt-2 flex items-center justify-center gap-2">
                                {girisYukleniyor ? 'SORGULANIYOR...' : 'SİSTEME GİRİŞ YAP'}
                            </button>

                            <div className="pt-2">
                                <button type="button" onClick={hizliSifreTalebi} className="text-xs font-bold text-slate-400 hover:text-red-500 transition-colors underline decoration-dotted">Şifremi Unuttum</button>
                            </div>
                        </form>
                    </div>
                </div>
            );
        } else if (gercekAktifEkran === 'dashboard') {
            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    {renderOrtakHeader(false)}
                    <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6">
                        {sifreUyariGoster && (<div className="bg-red-50 border border-red-200 p-4 rounded-xl shadow-sm mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 animate-pulse"><div className="flex items-center gap-3"><span className="text-2xl">⚠️</span><div className="text-left"><h4 className="text-red-800 font-black text-sm tracking-wide">GÜVENLİK UYARISI</h4><p className="text-red-700 text-xs font-medium">Sisteme varsayılan şifre (1923) ile giriş yaptınız. Lütfen şifrenizi güncelleyin.</p></div></div><button onClick={() => setSifreDegistirAcik(true)} className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded shadow-sm text-xs tracking-widest w-full sm:w-auto">ŞİFREMİ DEĞİŞTİR</button></div>)}
                        
                        {/* 🔥 MÜSAİTLİK PENCERESİ HATIRLATICISI 🔥 */}
                        {isMazeretWindowOpen(aktifSehir) && !zorunluMazeret && (
                            <div className="bg-gradient-to-br from-red-600 to-red-900 border-2 border-red-400 p-4 md:p-5 rounded-xl shadow-[0_0_20px_rgba(220,38,38,0.4)] mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 animate-fade-in-down">
                                <div className="flex items-center gap-4">
                                    <span className="text-4xl animate-bounce drop-shadow-md">📢</span>
                                    <div className="text-left">
                                        <h4 className="text-white font-black text-sm md:text-base tracking-widest uppercase drop-shadow-sm">MÜSAİTLİK PENCERESİ ŞU AN AÇIK!</h4>
                                        <p className="text-red-100 text-[10px] md:text-xs font-medium mt-1 leading-relaxed">Önümüzdeki hafta için formunuzu başarıyla doldurdunuz. <strong className="text-white bg-red-950/50 px-1.5 py-0.5 rounded border border-red-800">{aktifSehir === 'kocaeli' ? 'Pazartesi' : 'Salı'} 23:59'a kadar</strong> fikrinizi değiştirip güncelleyebilirsiniz.</p>
                                    </div>
                                </div>
                                <button onClick={() => { setAktifEkran('mazeretBildir'); }} className="bg-white hover:bg-slate-100 text-red-800 font-black py-3 px-5 rounded-lg shadow-lg text-xs tracking-widest w-full sm:w-auto shrink-0 whitespace-nowrap border border-red-200 transition-transform hover:scale-105">
                                    GÖZAT / GÜNCELLE
                                </button>
                            </div>
                        )}

                        <div className="bg-slate-800 rounded-2xl shadow-xl p-6 mb-6 flex flex-col md:flex-row items-center md:items-start justify-between gap-6 border-t-4 border-blue-500 relative overflow-hidden">
                            <div className="text-center md:text-left flex-1 relative z-10 w-full"><h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">{turkceBuyukHarf(seciliKomiser?.ad_soyad || 'KOMİSER')}</h2><div className="mt-2 flex flex-wrap justify-center md:justify-start gap-2"><span className="bg-slate-700 text-blue-100 font-mono text-xs font-bold px-3 py-1.5 rounded-md border border-slate-600 shadow-sm">SİCİL NO: {seciliKomiser?.komiser_id || '-'}</span><span className="bg-blue-900/50 text-blue-200 text-xs font-bold px-3 py-1.5 rounded-md border border-blue-800 shadow-sm">BU SEZON: {Array.isArray(komiserMaclari) ? komiserMaclari.length : 0} GÖREV</span></div><div className="mt-5 space-y-3 animate-fade-in-down w-full">
    {(() => {
        // 🔥 2.5 SAAT (150 DAKİKA) GECİKME RADARI 🔥
        const gecikenMaclar = tebellugEdilenMaclar.filter((m: any) => !m.skor_girildi && getZaman(m) > 0 && Date.now() >= getZaman(m) + (150 * 60 * 1000));
        return (
            <>
                {tebellugBekleyenSayisi > 0 ? (
                    <div className="bg-blue-50 border border-blue-300 text-blue-900 px-4 py-3 rounded-lg flex flex-col sm:flex-row items-center justify-between shadow-sm animate-pulse gap-3"><span className="font-bold text-xs md:text-sm flex items-center gap-2">🔔 Yeni Atanan {tebellugBekleyenSayisi} Göreviniz Var!</span><button onClick={() => setAktifEkran('gorevKartlari')} className="w-full sm:w-auto text-[10px] md:text-xs bg-blue-700 hover:bg-blue-800 text-white font-bold py-2 px-4 rounded shadow border border-blue-600">ÖNCE TEBELLÜĞ ET</button></div>
                ) : (
                    <>
                        {/* 🚨 GECİKME ALARMI BURADA ÇALIŞACAK! 🚨 */}
                        {gecikenMaclar.length > 0 && (
                            <div className="bg-red-600 border-2 border-red-800 text-white px-4 py-3 rounded-lg flex flex-col sm:flex-row items-center justify-between shadow-lg animate-pulse gap-3"><span className="font-black text-xs md:text-sm flex items-center gap-2 text-center sm:text-left">🚨 DİKKAT: SÜRESİ DOLAN {gecikenMaclar.length} MAÇINIZ VAR! LÜTFEN ACİLEN HIZLI SKOR GİRİNİZ!</span><button onClick={() => setAktifEkran('skorRapor')} className="w-full sm:w-auto text-[10px] md:text-xs bg-red-900 hover:bg-black text-white font-black py-2 px-4 rounded shadow border border-red-950">GİRİŞ YAP</button></div>
                        )}
                        {eksikSkorSayisi > 0 && (<div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-lg flex flex-col sm:flex-row items-center justify-between shadow-sm gap-3"><span className="font-bold text-xs md:text-sm flex items-center gap-2 text-center sm:text-left">⏳ Skoru Beklenen {eksikSkorSayisi} Maçınız Var</span><button onClick={() => setAktifEkran('skorRapor')} className="w-full sm:w-auto text-[10px] md:text-xs bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded shadow border border-amber-500">GİRİŞ YAP</button></div>)}
                        {eksikDetayliSayisi > 0 && (<div className="bg-red-50 border border-red-300 text-red-900 px-4 py-3 rounded-lg flex flex-col sm:flex-row items-center justify-between shadow-sm gap-3"><span className="font-bold text-xs md:text-sm flex items-center gap-2 text-center sm:text-left">📝 Detaylı Raporu Beklenen {eksikDetayliSayisi} Maçınız Var</span><button onClick={() => setAktifEkran('skorRapor')} className="w-full sm:w-auto text-[10px] md:text-xs bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded shadow border border-red-500">RAPORLA</button></div>)}
                        {herSeyTamam && (<div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-lg flex items-start shadow-sm animate-fade-in-up"><span className="text-2xl md:text-3xl mr-3 mt-1">✅</span><div><h4 className="font-black text-sm md:text-base tracking-wider text-emerald-900">{globalAktifHaftaNo}. HAFTA GÖREVLERİ TAMAMLANDI</h4><p className="text-[10px] md:text-xs font-medium mt-0.5 text-emerald-800">Tarafınıza tevdi edilen tüm müsabakaları tebellüğ ettiniz ve raporlamalarını eksiksiz tamamladınız. İzmir Şube Yönetimi adına teşekkür ederiz.</p></div></div>)}
                    </>
                )}
            </>
        );
    })()}
</div></div>

                            {/* 🔥 GÜNCELLENEN BUTONLAR (KULLANIM, ŞİFRE) 🔥 */}
                            <div className="flex flex-col gap-2 w-full md:w-auto z-20 shrink-0 mt-2 md:mt-0 justify-center">
                                <button onClick={() => setRehberAcik(true)} className="flex-1 md:flex-none justify-center bg-blue-600 hover:bg-blue-700 text-white border border-blue-500 py-3 px-4 md:p-2.5 rounded-lg shadow-md transition-colors text-xs font-bold flex items-center gap-2">KULLANIM REHBERİ</button>
                                <button onClick={() => setSifreDegistirAcik(true)} className="flex-1 md:flex-none justify-center bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-500 py-3 px-4 md:p-2.5 rounded-lg shadow-md transition-colors text-xs font-bold flex items-center gap-2">ŞİFREMİ DEĞİŞTİR</button>
                            </div>
                        </div>

                        {/* ANA AKSİYON KARTLARI (GÖREV - RAPOR - STATÜLER) - TÜRKİYE TEMASI */}
                        <div className="grid grid-cols-2 gap-3 mb-6">

                            {/* 1. GÖREV KARTIM (Kırmızı Tema) */}
                            <button onClick={() => setAktifEkran('gorevKartlari')} className="bg-gradient-to-br from-red-600 to-red-800 text-white p-5 rounded-xl shadow-md flex flex-col items-center justify-center gap-2 hover:shadow-lg hover:scale-[1.02] transition-all border border-red-500 relative group">
                                <svg className="w-10 h-10 md:w-12 md:h-12 mb-1 text-white group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                                </svg>
                                <span className="text-xs md:text-sm font-black tracking-widest text-center">GÖREV KARTIM</span>
                                {tebellugBekleyenSayisi > 0 && <span className="absolute top-2 right-2 bg-white text-red-700 text-[9px] font-black px-2 py-0.5 rounded-full animate-bounce shadow-md">{tebellugBekleyenSayisi} YENİ</span>}
                            </button>

                            {/* 2. SKOR VE RAPOR (Beyaz Tema - Kırmızı İkon) */}
                            <button onClick={() => setAktifEkran('skorRapor')} className="bg-white text-slate-800 p-5 rounded-xl shadow-md flex flex-col items-center justify-center gap-2 hover:shadow-lg hover:scale-[1.02] transition-all border-b-4 border-red-600 group">
                                <svg className="w-10 h-10 md:w-12 md:h-12 mb-1 text-red-600 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                                </svg>
                                <span className="text-[10px] md:text-xs font-black tracking-widest text-center leading-tight">SKOR VE SAHA RAPORU</span>
                            </button>

                            {/* 3. STATÜLER VE TALİMATLAR (Koyu Tema - Kırmızı Çizgi) */}
                            <button onClick={() => { setAcikStatuKategori('gelisim'); setStatuModalAcik(true); } } className="col-span-2 bg-slate-900 text-white p-5 rounded-xl shadow-md flex flex-col items-center justify-center gap-2 hover:shadow-lg hover:bg-slate-800 hover:scale-[1.01] transition-all border-l-4 border-r-4 border-red-600 group">
                                <svg className="w-10 h-10 md:w-12 md:h-12 mb-1 text-slate-300 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                                </svg>
                                <span className="text-xs md:text-sm font-black tracking-widest text-center">LİG STATÜLERİ VE TALİMATLAR</span>
                            </button>
                        </div>
                        <button onClick={() => setAktifEkran('bultenArama')} className="w-full mb-4 flex items-center justify-between p-5 md:p-6 rounded-2xl shadow-sm bg-slate-800 border-2 border-slate-700 hover:bg-slate-900 transition-all transform hover:scale-[1.01] group overflow-hidden relative"><div className="text-left relative z-10"><h4 className="font-black text-lg md:text-xl text-white tracking-wide">🔍 {(String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735')) ? 'TÜM SEZON ARŞİV ARAMA (SÜPER ADMİN)' : 'HAFTALIK BÜLTEN VE GÖREV ARAMA'}</h4><p className="text-xs md:text-sm mt-1 text-slate-400 font-medium">Saha, takım veya komiser ismine göre İzmir'deki {(String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735')) ? 'TÜM SEZON görevlerini' : 'tüm güncel görevleri'} sorgulayın.</p></div></button>
                        <button onClick={() => setAktifEkran('istatistiklerim')} className="w-full mb-4 flex items-center justify-between p-5 md:p-6 rounded-2xl shadow-sm bg-slate-800 border-2 border-slate-700 hover:bg-slate-900 transition-all transform hover:scale-[1.01] group overflow-hidden relative"><div className="text-left relative z-10"><h4 className="font-black text-lg md:text-xl text-white tracking-wide">SEZONLUK İSTATİSTİKLERİM</h4><p className="text-xs md:text-sm mt-1 text-slate-400 font-medium">Görev aldığınız liglerin detaylı dökümü.</p></div></button>

                        {/* 🔥 GÜNCELLENEN MÜSAİTLİK BUTONU 🔥 */}
                        <button onClick={() => setAktifEkran('mazeretBildir')} className="w-full mb-4 flex items-center justify-between p-5 md:p-6 rounded-2xl shadow-sm bg-slate-800 border-2 border-slate-700 hover:bg-slate-900 transition-all transform hover:scale-[1.01] group overflow-hidden relative"><div className="text-left relative z-10"><h4 className="font-black text-lg md:text-xl text-white tracking-wide">MÜSAİTLİK VE MAZERET BİLDİRİMİ</h4><p className="text-xs md:text-sm mt-1 text-slate-400 font-medium">Gelecek hafta için görev alma durumunuzu belirtin.</p></div></button>

                        {/* 🔥 GÜNCELLENEN BORDRO BUTONU (DOLAR SİLİNDİ, EN ALTA ALINDI) 🔥 */}
                        <button onClick={() => setAktifEkran('bordrolarim')} className="w-full flex items-center justify-between p-5 md:p-6 rounded-2xl shadow-sm bg-slate-800 border-2 border-slate-700 hover:bg-slate-900 transition-all transform hover:scale-[1.01] group overflow-hidden relative"><div className="text-left relative z-10"><h4 className="font-black text-lg md:text-xl text-white tracking-wide">BORDROLARIM</h4><p className="text-xs md:text-sm mt-1 text-slate-400 font-medium">Aylık görev dökümleriniz ve hakediş listeleriniz.</p></div></button>

                        {/* 🔥 EVRAKLARIM BUTONU (ADMİN ONAYLI HERKESE AÇIK VEYA 3 PİLOT SİCİL) 🔥 */}
                        {vizeEvrakYetkiliMi(seciliKomiser, vizeHerkeseAcik) && (
                            <button
                                onClick={() => setAktifEkran('evraklarim')}
                                className="w-full mt-4 flex items-center justify-between p-5 md:p-6 rounded-2xl shadow-md bg-slate-900 border-2 border-cyan-500/70 hover:bg-slate-950 transition-all transform hover:scale-[1.01] group overflow-hidden relative"
                            >
                                <div className="text-left relative z-10">
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-black text-lg md:text-xl text-cyan-300 tracking-wide">🪪 EVRAKLARIM (VİZE YENİLEME)</h4>
                                        <span className="bg-cyan-500 text-slate-950 text-[10px] font-black px-2.5 py-0.5 rounded-full">2027-2028</span>
                                    </div>
                                    <p className="text-xs md:text-sm mt-1 text-slate-300 font-medium">
                                        EK-2 Vize Formu, Vesikalık Fotoğraf, Adli Sicil Kaydı ve Sağlık Raporu yükleme merkezi.
                                    </p>
                                </div>
                            </button>
                        )}
                    </div>
                </main>
            );
        } else if (gercekAktifEkran === 'evraklarim' && vizeEvrakYetkiliMi(seciliKomiser, vizeHerkeseAcik)) {
            ekranIcerigi = (
                <EvraklarimVizeStudyosu
                    seciliKomiser={seciliKomiser}
                    aktifSehir={aktifSehir}
                    varsayilanTc={tcKimlik}
                    renderOrtakHeader={renderOrtakHeader}
                />
            );
        } else if (gercekAktifEkran === 'bordrolarim') {

            const bordroGruplari: Record<string, any[]> = {};
            const maclarForBordro = Array.isArray(komiserMaclari) ? komiserMaclari : [];

            maclarForBordro.forEach(mac => {
                if (mac.mac_durumu === 'iptal_edildi') return;
                if (!isBordroKategori(mac.kategori_adi)) return;
                if (!isHakedisTamam(mac, seciliKomiser)) return;
                const ayYil = getAyYil(mac.tarih);
                if (ayYil) {
                    if (!bordroGruplari[ayYil]) bordroGruplari[ayYil] = [];
                    bordroGruplari[ayYil].push(mac);
                }
            });

            const siraliAylar = Object.keys(bordroGruplari).sort((a, b) => b.localeCompare(a));
            const aylarIsim = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];

            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    {renderOrtakHeader(true)}
                    <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                        <div className="bg-white rounded-xl p-5 md:p-8 border border-slate-200 shadow-sm mb-6">
                            <div className="text-center md:text-left mb-6 border-b border-slate-200 pb-5">
                                <h3 className="text-2xl md:text-3xl font-black text-slate-800 uppercase tracking-tight">MAÇ BORDROLARIM VE HAKEDİŞLER</h3>
                                <p className="text-sm md:text-base font-bold text-slate-500 mt-2">Aylık görev dökümleriniz burada listelenir. Üzerine tıklayarak maçlarınızı inceleyebilir ve resmi PDF oluşturabilirsiniz.</p>
                            </div>

                            {siraliAylar.length === 0 ? (
                                <div className="text-center bg-slate-50 p-10 rounded-2xl border border-slate-200"><span className="text-5xl block mb-4 opacity-50">💸</span><p className="text-sm font-bold tracking-widest text-slate-500">HENÜZ BORDROYA UYGUN GÖREV ALDIĞINIZ BİR MAÇ BULUNMUYOR.</p></div>
                            ) : (
                                <div className="space-y-4">
                                    {siraliAylar.map(ayYil => {
                                        const [yil, ay] = ayYil.split('-');
                                        const ayIsmi = aylarIsim[Number(ay) - 1];
                                        const maclar = bordroGruplari[ayYil].sort(siralamaFiltresi).reverse();
                                        const isAcik = acikBordroAy === ayYil;

                                        return (
                                            <div key={ayYil} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                                                <button onClick={() => setAcikBordroAy(isAcik ? null : ayYil)} className="w-full p-5 flex justify-between items-center bg-slate-800 text-white hover:bg-slate-900 transition-colors">
                                                    <div className="text-left">
                                                        <h4 className="text-lg font-black tracking-widest">{ayIsmi} {yil} BORDROSU</h4>
                                                        <p className="text-xs text-blue-300 font-bold mt-1">TOPLAM GÖREV: {maclar.length} MAÇ</p>
                                                    </div>
                                                    <span className="text-xl">{isAcik ? '▲' : '▼'}</span>
                                                </button>
                                                {isAcik && (
                                                    <div className="p-4 bg-slate-50">
                                                        <button onClick={() => setTamEkranBordroAy(ayYil)} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-lg shadow-sm tracking-widest transition-colors mb-4 flex items-center justify-center gap-2 text-sm uppercase">
                                                            <span className="text-xl">🖨️</span> RESMİ BORDRO (PDF) OLUŞTUR VE YAZDIR
                                                        </button>
                                                        <div className="space-y-3">
                                                            {maclar.map((mac: any, i: number) => {
                                                                const anaKat = getAnaKategori(mac.kategori_adi);
                                                                return (
                                                                    <div key={i} className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-3">
                                                                        <div>
                                                                            <div className="flex items-center gap-2 mb-1">
                                                                                <span className="bg-slate-100 text-slate-700 border border-slate-300 text-[9px] px-2 py-0.5 rounded font-black tracking-wider uppercase">{formatMacKodu(mac.mac_kodu)}</span>
                                                                                <span className="text-slate-500 text-[10px] font-bold uppercase">{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</span>
                                                                                {anaKat === 'profesyonel' && <span className="bg-red-100 text-red-700 border border-red-200 text-[9px] px-2 py-0.5 rounded font-black tracking-wider uppercase">PROFESYONEL</span>}
                                                                            </div>
                                                                            <div className="font-black text-slate-800 text-sm md:text-base leading-tight uppercase">{turkceBuyukHarf(mac.ev_sahibi)} <span className="text-slate-400 font-medium">vs</span> {turkceBuyukHarf(mac.misafir_takim)}</div>
                                                                            <div className="text-[10px] text-slate-500 mt-1 uppercase font-bold">📍 {turkceBuyukHarf(mac.saha)} | <span className="text-blue-600">{turkceBuyukHarf(mac.kategori_adi)}</span></div>
                                                                        </div>
                                                                        <div className="text-left md:text-right">
                                                                            <span className="text-[10px] font-black uppercase text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded">{turkceBuyukHarf(gorevTuruBelirle(mac.kategori_adi, mac.mac_kodu))}</span>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </main>
            );
        } else if (gercekAktifEkran === 'gorevKartlari') {
            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans relative">
                    {renderOrtakHeader(true)}
                    <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                        <div id="gorev-karti-alani" className="min-h-full">
                            <div className="bg-white p-4 rounded-xl shadow-sm mb-5 border-b-4 border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4"><div className="text-center md:text-left"><h4 className="text-lg font-black text-slate-800 tracking-wide">{turkceBuyukHarf(seciliKomiser?.ad_soyad || '-')}</h4><p className="text-blue-700 font-bold mt-1">{aktifKartHaftaNo}. HAFTA GÖREV BÜLTENİ</p></div><div className="flex flex-wrap justify-center gap-2"><button onClick={tebellugKaydet} disabled={hepsiTebellugEdilmis || tebellugYukleniyor || gecerliAktifMaclar.length === 0} className={`text-sm font-bold py-2 px-4 rounded-lg shadow flex items-center gap-2 transition-colors ${hepsiTebellugEdilmis ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200' : gecerliAktifMaclar.length > 0 ? 'bg-blue-700 hover:bg-blue-800 text-white' : 'bg-slate-300 text-slate-500 cursor-not-allowed'}`}>{tebellugYukleniyor ? 'İŞLENİYOR...' : hepsiTebellugEdilmis ? '✓ TEBELLÜĞ EDİLDİ' : 'TEBELLÜĞ ET (GÖREVLERİ ALDIM)'}</button><button onClick={kartiIndir} className="bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold py-2 px-4 rounded-lg shadow">İNDİR / PAYLAŞ</button></div></div>
                            {macYukleniyor ? (<div className="text-center text-slate-600 py-8 animate-pulse font-black tracking-widest">GÖREVLERİNİZ ARANIYOR...</div>) : (
                                <Fragment>
                                    <div className="mb-6">
                                        {gecerliAktifMaclar.length === 0 ? (
                                            buHaftaTamamlananMaclar.length > 0 ? (
                                                <div className="text-center text-emerald-800 py-8 px-4 bg-emerald-50 rounded-xl text-sm font-black border border-emerald-200 shadow-sm">
                                                    ✅ Bu haftaki tüm görevlerinizin skor ve raporlarını eksiksiz tamamladınız. Tamamlanan müsabakalarınız aşağıdaki Geçmiş Maç Arşivi'ne taşınmıştır.
                                                </div>
                                            ) : (
                                                <div className="text-center text-slate-500 py-8 bg-white rounded-xl text-sm font-bold border border-slate-200">Aktif göreviniz bulunmuyor.</div>
                                            )
                                        ) : (
                                            <div className="space-y-4">{gecerliAktifMaclar.map((mac: any, idx: number) => (<div key={mac.id || `gkart-${idx}`}>{renderOrjinalGorevKarti(mac, false)}</div>))}</div>
                                        )}
                                    </div>
                                    {Object.keys(gecmisHaftalar).length > 0 && (
                                        <div className="mt-8 border-t border-slate-300 pt-6">
                                            <button onClick={() => setArsivAcik(!arsivAcik)} className="w-full bg-slate-800 hover:bg-slate-900 text-white font-semibold py-4 px-5 rounded-xl shadow-sm flex justify-between items-center transition-colors"><span className="text-sm md:text-base tracking-widest font-black">GEÇMİŞ MAÇ ARŞİVİ</span><span className="text-xl">{arsivAcik ? '▲' : '▼'}</span></button>
                                            {arsivAcik && (<div className="mt-4 space-y-4">{Object.keys(gecmisHaftalar).map(Number).sort((a: number, b: number) => b - a).map((haftaNo: number) => (<div key={`hafta-${haftaNo}`} className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white"><button onClick={() => haftaToggle(haftaNo)} className="w-full bg-white text-slate-800 font-bold py-3 px-5 flex justify-between items-center text-xs md:text-sm hover:bg-slate-50 border-b border-slate-100"><span>{haftaNo}. HAFTA GÖREVLERİ <span className="bg-slate-800 text-white text-[10px] md:text-xs px-2 py-1 rounded ml-2">{(gecmisHaftalar[haftaNo] || []).length} GÖREV</span></span><span className="text-slate-400">{acikHaftalar.includes(haftaNo) ? '▲' : '▼'}</span></button>{acikHaftalar.includes(haftaNo) && (<div className="p-2 md:p-4 bg-slate-50 space-y-4">{(gecmisHaftalar[haftaNo] || []).map((mac: any, idx: number) => (<div key={mac.id || `gecmis-${idx}`} className="opacity-95 hover:opacity-100 transition-opacity">{renderOrjinalGorevKarti(mac, true)}</div>))}</div>)}</div>))}</div>)}
                                        </div>
                                    )}
                                </Fragment>
                            )}
                        </div>
                    </div>
                </main>
            );
        } else if (gercekAktifEkran === 'skorRapor') {
            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    <datalist id="hakem-listesi">{hakemListesi?.map((hakem: string, i: number) => <option key={`hakem-${i}`} value={hakem || ''} />)}</datalist>
                    <datalist id="gozlemci-listesi">{gozlemciListesi?.map((gozlemci: string, i: number) => <option key={`gozlemci-${i}`} value={gozlemci || ''} />)}</datalist>
                    {renderOrtakHeader(true)}
                    <div className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                        <div className="bg-white p-5 rounded-xl shadow-sm mb-4 border-b-4 border-slate-800 text-center border border-slate-200"><h4 className="text-xl md:text-2xl font-black text-slate-800 tracking-widest">SKOR VE SAHA RAPORU</h4><p className="text-slate-500 text-xs md:text-sm mt-1 font-medium">Hızlı skoru bildirebilir ve detaylı rapor oluşturabilirsiniz.</p></div>
                        {buHaftaTamamlananMaclar.length > 0 && (
                            <div className="grid grid-cols-2 gap-2 mb-6">
                                <button onClick={() => { setTamamlananSkorGoster(false); skorFormunuSifirla(); }} className={`py-3 px-4 rounded-xl font-black text-xs md:text-sm tracking-wider border-2 transition-all ${!tamamlananSkorGoster ? 'bg-slate-800 text-white border-slate-900 shadow-md' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                                    ⏳ BEKLEYEN GÖREVLER ({tebellugEdilenMaclar.length})
                                </button>
                                <button onClick={() => { setTamamlananSkorGoster(true); skorFormunuSifirla(); }} className={`py-3 px-4 rounded-xl font-black text-xs md:text-sm tracking-wider border-2 transition-all ${tamamlananSkorGoster ? 'bg-emerald-700 text-white border-emerald-800 shadow-md' : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'}`}>
                                    ✅ BU HAFTA TAMAMLANANLAR ({buHaftaTamamlananMaclar.length})
                                </button>
                            </div>
                        )}
                        {(tamamlananSkorGoster ? buHaftaTamamlananMaclar : tebellugEdilenMaclar).length === 0 ? (
                            <div className="text-center bg-white p-10 rounded-2xl shadow-sm text-slate-500 border border-slate-200"><span className="text-5xl block mb-4 opacity-50">{buHaftaTamamlananMaclar.length > 0 ? '✅' : '📋'}</span><p className="text-sm font-bold tracking-widest">{buHaftaTamamlananMaclar.length > 0 ? 'BEKLEYEN TÜM RAPORLARINIZI TAMAMLADINIZ. WHATSAPP KOPYALAMA VEYA GÜNCELLEME İÇİN ÜSTTEKİ "BU HAFTA TAMAMLANANLAR" SEKMESİNİ KULLANABİLİRSİNİZ.' : 'RAPORLANACAK AKTİF (TEBELLÜĞ EDİLMİŞ) GÖREVİNİZ BULUNMUYOR.'}</p></div>
                        ) : (
                            <div className="space-y-4 md:space-y-6">
                                {(tamamlananSkorGoster ? buHaftaTamamlananMaclar : tebellugEdilenMaclar).map((mac: any, idx: number) => {

                                    if (!mac) return null;
                                    const acikMi = acikSkorMacId === mac.id;
                                    const raporGonderilmis = mac.skor_girildi === true;
                                    const detayliGoster = detayliRaporGosterilirMi(mac.kategori_adi);
                                    const pDetay = parseDetay(mac.tff_rapor_detaylari);
                                    const detayliGonderilmis = pDetay?.detayli_kaydedildi === true;
                                    
                                    let borderClass = 'border-slate-200';
                                    if (!raporGonderilmis) { borderClass = 'border-slate-300 hover:border-slate-400'; } 
                                    else if (detayliGoster && !detayliGonderilmis) { borderClass = 'border-red-400'; } 
                                    else { borderClass = 'border-green-500'; }
                                    
                                    if (acikMi) borderClass = 'border-slate-900 shadow-2xl -mx-4 md:mx-0 rounded-none md:rounded-2xl border-x-0 md:border-x-2';
                                    return (
                                        <div key={mac.id || `skor-${idx}`} className={`bg-white rounded-xl shadow-sm border-2 transition-all overflow-hidden ${borderClass}`}>
                                            <button 
                                                onClick={() => raporFormunuAc(mac)} 
                                                className={`w-full text-left p-4 md:p-5 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:bg-slate-50 transition-colors ${raporGonderilmis && !acikMi ? 'bg-slate-50' : ''}`}
                                            >
                                                <div className="w-full sm:w-auto pr-0 sm:pr-4">
                                                    <div className="flex flex-wrap items-center gap-2 mb-2"><span className="bg-slate-100 text-slate-800 border border-slate-300 text-[9px] md:text-[10px] px-2 py-0.5 rounded font-black tracking-wider uppercase">{formatMacKodu(mac?.mac_kodu)}</span><span className={`${detayliGoster ? 'text-blue-700 bg-blue-50 border-blue-200' : 'text-slate-700 bg-slate-100 border-slate-300'} border text-[10px] md:text-[11px] px-2 py-0.5 rounded font-black tracking-wider`}>{turkceBuyukHarf(mac?.kategori_adi || 'LİG BELİRTİLMEMİŞ')}</span><span className="text-slate-500 text-[10px] md:text-xs font-bold">{turkceBuyukHarf(gorevTuruBelirle(mac?.kategori_adi, mac?.mac_kodu))}</span></div>
                                                    <div className="flex flex-col gap-1 mb-1 mt-2"><span className="font-black text-base md:text-xl text-slate-900 leading-snug truncate">{turkceBuyukHarf(mac?.ev_sahibi || '-')}</span><span className="font-black text-base md:text-xl text-slate-900 leading-snug truncate">{turkceBuyukHarf(mac?.misafir_takim || '-')}</span></div>
                                                    <p className="text-slate-500 text-[10px] md:text-xs mt-2 font-medium">{turkceBuyukHarf(mac?.saha || '-')} | <span className="font-bold text-slate-700">{guvenliTarih(mac?.tarih)} - {guvenliSaat(mac?.saat)}</span></p>
                                                </div>
                                                <div className="w-full sm:w-auto flex justify-end mt-2 sm:mt-0">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex flex-col gap-2 items-end w-full sm:w-auto">
                                                            {/* 🔥 MAÇ ÖNÜ KAYIT BUTONU (KARTIN DIŞINA, SKOR BEKLENİYOR'UN ÜSTÜNE ALINDI) 🔥 */}
                                                            {!mac.skor_girildi && (
                                                                <button 
                                                                    onClick={(e) => { e.stopPropagation(); macOnuPenceresiAc(mac); }} 
                                                                    className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-800 px-3 py-2 rounded-md text-[10px] md:text-[11px] font-black shadow-sm border border-indigo-200 transition-colors flex items-center justify-center gap-1 min-w-[160px] md:min-w-[180px] tracking-widest"
                                                                >
                                                                    📝 MAÇ ÖNÜ NOTLARI
                                                                </button>
                                                            )}
                                                            <span className={`px-3 py-2 rounded-md text-[10px] md:text-[11px] font-black shadow-sm flex items-center justify-center min-w-[160px] md:min-w-[180px] tracking-widest border ${raporGonderilmis ? 'bg-green-100 text-green-800 border-green-300' : 'bg-red-600 text-white border-red-700 animate-pulse'}`}>
                                                                {raporGonderilmis ? '✓ SKOR GÖNDERİLDİ' : '❌ SKOR BEKLENİYOR'}
                                                            </span>
                                                            {detayliGoster && (<span className={`px-3 py-2 rounded-md text-[10px] md:text-[11px] font-black shadow-sm flex items-center justify-center min-w-[160px] md:min-w-[180px] tracking-widest border ${detayliGonderilmis ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-red-50 text-red-800 border-red-300 animate-pulse'}`}>{detayliGonderilmis ? '✓ DETAYLI TAMAM' : '🚨 DETAYLI RAPOR YOK'}</span>)}
                                                            
                                                            {/* 🔥 KOPYALA BUTONU: Skor girildikten sonra aktif olur 🔥 */}
                                                            {raporGonderilmis && (
                                                                <button 
                                                                    onClick={(e) => { e.stopPropagation(); macKopyala(mac); }} 
                                                                    className="w-full bg-slate-800 hover:bg-slate-900 text-white px-3 py-2 rounded-md text-[10px] md:text-[11px] font-black shadow-sm border border-slate-700 transition-colors"
                                                                >
                                                                    WHATSAPP İÇİN KOPYALA
                                                                </button>
                                                            )}
                                                        </div>
                                                        <div className={`hidden sm:flex items-center justify-center w-10 h-10 shrink-0 rounded-full border shadow-sm transition-colors ${acikMi ? 'bg-slate-800 border-slate-900 text-white' : 'bg-slate-50 border-slate-200 text-slate-500'}`}><span className="text-lg font-black leading-none">{acikMi ? '▲' : '▼'}</span></div>
                                                    </div>
                                                </div>
                                            </button>
                                            {acikMi && (
                                                <RaporKomutaStudyosu
                                                    mac={mac}
                                                    seciliKomiser={seciliKomiser}
                                                    aktifSehir={aktifSehir}
                                                    macDurumu={macDurumu}
                                                    setMacDurumu={setMacDurumu}
                                                    olayDurumu={olayDurumu}
                                                    setOlayDurumu={setOlayDurumu}
                                                    evSkor={evSkor}
                                                    setEvSkor={setEvSkor}
                                                    misafirSkor={misafirSkor}
                                                    setMisafirSkor={setMisafirSkor}
                                                    skorSecenekleri={skorSecenekleri}
                                                    raporNotu={raporNotu}
                                                    handleHizliNotChange={handleHizliNotChange}
                                                    raporDetay={raporDetay}
                                                    setRaporDetay={setRaporDetay}
                                                    raporDetayGuncelle={raporDetayGuncelle}
                                                    gelisimGuncelle={gelisimGuncelle}
                                                    hakemListesi={hakemListesi}
                                                    setHakemListesi={setHakemListesi}
                                                    gozlemciListesi={gozlemciListesi}
                                                    setGozlemciListesi={setGozlemciListesi}
                                                    ekRaporFotolar={ekRaporFotolar}
                                                    ekRaporDosyalar={ekRaporDosyalar}
                                                    handleFotoYukle={handleFotoYukle}
                                                    handleAkilliPdfYukle={handleAkilliPdfYukle}
                                                    ekRaporEkle={ekRaporEkle}
                                                    ekRaporSil={ekRaporSil}
                                                    ekRaporGuncelle={ekRaporGuncelle}
                                                    skorKaydediliyor={skorKaydediliyor}
                                                    skorRaporunuGonder={skorRaporunuGonder}
                                                    raporGonderilmis={raporGonderilmis}
                                                    detayliGoster={detayliGoster}
                                                    detayliGonderilmis={detayliGonderilmis}
                                                    onizlemeModu={onizlemeModu}
                                                    setOnizlemeModu={setOnizlemeModu}
                                                    renderTffRaporu={renderTffRaporu}
                                                    tffTutanakIndir={tffTutanakIndir}
                                                />
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </main>
            );
        } else if (gercekAktifEkran === 'istatistiklerim') {

            const renderIstatistikListe = (liste: any[], baslik: string, toplamSayi: number) => (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-5">
                    <h4 className="text-slate-800 font-black text-sm tracking-widest mb-4 border-b border-slate-200 pb-2 flex justify-between items-center">
                        {baslik} <span className="bg-slate-800 text-white px-2.5 py-1 rounded text-xs">{toplamSayi}</span>
                    </h4>
                    <ul className="space-y-2">
                        {liste.length === 0 && <li className="text-xs text-slate-400 italic">Bu kategoride kayıt yok.</li>}
                        {liste.map(([kat, maclar]: [string, any[]]) => {
                            const isKatAcik = acikIstatistikKategori === kat;
                            return (
                                <li key={kat} className="bg-white rounded text-xs border border-slate-200 shadow-sm overflow-hidden transition-all duration-300">
                                    <button onClick={() => setAcikIstatistikKategori(isKatAcik ? null : kat)} className={`w-full flex justify-between items-center p-3 transition-colors focus:outline-none ${isKatAcik ? 'bg-slate-800' : 'hover:bg-slate-50'}`}>
                                        <span className={`font-bold truncate pr-2 text-left ${isKatAcik ? 'text-white' : 'text-slate-700'}`}>{kat}</span>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className={`px-2 py-0.5 rounded font-black border ${isKatAcik ? 'bg-slate-700 text-white border-slate-600' : 'bg-slate-100 text-slate-800 border-slate-300'}`}>{maclar.length}</span>
                                            <span className={`font-black transition-transform ${isKatAcik ? 'rotate-180 text-emerald-400' : 'text-slate-400'}`}>▼</span>
                                        </div>
                                    </button>

                                    {isKatAcik && (
                                        <div className="bg-slate-100 p-2 border-t border-slate-200 space-y-2 animate-fade-in-down">
                                            {maclar.sort(siralamaFiltresi).reverse().map(mac => {
                                                const isMacAcik = acikIstatistikMacId === mac.id;
                                                return (
                                                    <div key={mac.id} className="bg-white border border-slate-200 rounded overflow-hidden shadow-sm">
                                                        <button onClick={() => setAcikIstatistikMacId(isMacAcik ? null : mac.id)} className={`w-full flex justify-between items-center p-3 transition-colors focus:outline-none ${isMacAcik ? 'bg-blue-900 text-white' : 'hover:bg-slate-50 text-slate-700'}`}>
                                                            <div className="text-left pr-2">
                                                                <div className={`text-[10px] font-bold ${isMacAcik ? 'text-blue-300' : 'text-slate-500'}`}>{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</div>
                                                                <div className="font-black mt-0.5 leading-tight">{mac.ev_sahibi} <span className={isMacAcik ? 'text-blue-400' : 'text-slate-400'}>vs</span> {mac.misafir_takim}</div>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <span className={`px-2 py-1 rounded text-[10px] font-black tracking-widest ${mac.skor_girildi ? (isMacAcik ? 'bg-blue-800 text-blue-200' : 'bg-green-100 text-green-700 border border-green-200') : (isMacAcik ? 'bg-slate-800 text-slate-400' : 'bg-slate-200 text-slate-500 border border-slate-300')}`}>
                                                                    {mac.skor_girildi && mac.ev_sahibi_skor !== null ? `${mac.ev_sahibi_skor} - ${mac.misafir_skor}` : 'SKOR YOK'}
                                                                </span>
                                                                <span className={`transition-transform text-lg ${isMacAcik ? 'rotate-180 text-emerald-400' : 'text-slate-400'}`}>▼</span>
                                                            </div>
                                                        </button>
                                                        {isMacAcik && (
                                                            <div className="p-3 bg-slate-50 border-t border-slate-200 animate-fade-in-down">
                                                                <div className="transform scale-[0.98] origin-top">
                                                                    {renderOrjinalGorevKarti(mac, true)}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            );

            // YENİ: ARAMA MOTORU İŞLEMCİSİ
            const arananHakem = turkceBuyukHarf(istatistikHakemArama).trim();
            let hakemAramaSonuclari: any[] = [];

            if (arananHakem.length >= 3) {
                hakemAramaSonuclari = maclarForIstatistik.filter((mac: any) => {
                    if (!mac.skor_girildi) return false;
                    const detay = parseDetay(mac.tff_rapor_detaylari);
                    const h1 = turkceBuyukHarf(detay.hakem || '');
                    const h2 = turkceBuyukHarf(detay.y_hakem_1 || '');
                    const h3 = turkceBuyukHarf(detay.y_hakem_2 || '');
                    const h4 = turkceBuyukHarf(detay.hakem_4 || '');
                    const goz = turkceBuyukHarf(detay.gozlemci || '');

                    return h1.includes(arananHakem) || h2.includes(arananHakem) || h3.includes(arananHakem) || h4.includes(arananHakem) || goz.includes(arananHakem);
                }).sort(siralamaFiltresi).reverse();
            }

            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    {renderOrtakHeader(true)}
                    <div className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                        <div className="bg-white rounded-xl p-5 md:p-8 border border-slate-200 shadow-sm">
                            <div className="flex flex-col md:flex-row items-center justify-between border-b border-slate-200 pb-5 mb-8 gap-4">
                                <div className="text-center md:text-left">
                                    <h3 className="text-2xl md:text-3xl font-black text-slate-800 uppercase tracking-tight">{turkceBuyukHarf(seciliKomiser?.ad_soyad || 'KOMİSER')}</h3>
                                    <span className="text-slate-500 text-xs font-mono font-bold tracking-widest mt-1 inline-block">SİCİL: {seciliKomiser?.komiser_id || '-'}</span>
                                </div>
                                <div className="bg-slate-800 px-6 py-4 rounded-xl shadow-md border border-slate-700 min-w-[160px]">
                                    <div className="text-[10px] text-slate-400 font-bold tracking-widest text-center">TOPLAM GÖREV SAYISI</div>
                                    <div className="text-4xl font-black text-white text-center mt-1">{maclarForIstatistik.length}</div>
                                </div>
                            </div>

                            {/* 🔥 YENİ: HAKEM / GÖZLEMCİ ARAMA ÇUBUĞU 🔥 */}
                            <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-md mb-6 relative">
                                <div className="flex items-center gap-3">
                                    <span className="text-2xl hidden md:block">🕵️‍♂️</span>
                                    <input
                                        type="text"
                                        value={istatistikHakemArama}
                                        onChange={(e) => setIstatistikHakemArama(e.target.value)}
                                        placeholder="Hakem, Gözlemci ara..."
                                        className="w-full bg-slate-900 border-2 border-slate-600 text-white font-bold px-4 py-3 rounded-lg focus:border-blue-500 focus:outline-none transition-colors" />
                                    {istatistikHakemArama && (
                                        <button onClick={() => setIstatistikHakemArama('')} className="bg-red-900/50 hover:bg-red-800 text-red-400 px-4 py-3 rounded-lg font-bold transition-colors">SİL</button>
                                    )}
                                </div>
                            </div>

                            {arananHakem.length > 0 && arananHakem.length < 3 ? (
                                <div className="text-center p-4 text-slate-500 font-bold mb-6">Sistemin aramaya başlaması için en az 3 harf girmelisiniz...</div>
                            ) : arananHakem.length >= 3 ? (
                                /* 🎯 ARAMA SONUÇLARI EKRANI 🎯 */
                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 mb-6 animate-fade-in-down">
                                    <h4 className="text-slate-800 font-black text-sm tracking-widest mb-4 border-b border-slate-200 pb-2 flex justify-between items-center">
                                        ARAMA SONUÇLARI <span className="bg-slate-800 text-white px-2.5 py-1 rounded text-xs">{hakemAramaSonuclari.length} EŞLEŞME</span>
                                    </h4>
                                    {hakemAramaSonuclari.length === 0 ? (
                                        <div className="text-center p-6 text-slate-500 italic font-bold">"{arananHakem}" ismiyle çıkılmış bir maç kaydı bulunamadı.<br /><span className="text-xs font-normal mt-2 block">(Not: Sistem sadece sizin detaylı TFF raporu gönderdiğiniz maçların içinde arama yapabilir).</span></div>
                                    ) : (
                                        <div className="space-y-3">
                                            {hakemAramaSonuclari.map((mac) => {
                                                const isMacAcik = acikIstatistikMacId === mac.id;
                                                return (
                                                    <div key={mac.id} className="bg-white border border-slate-200 rounded overflow-hidden shadow-sm">
                                                        <button onClick={() => setAcikIstatistikMacId(isMacAcik ? null : mac.id)} className={`w-full flex justify-between items-center p-3 transition-colors focus:outline-none ${isMacAcik ? 'bg-emerald-900 text-white' : 'hover:bg-emerald-50 text-slate-700'}`}>
                                                            <div className="text-left pr-2">
                                                                <div className={`text-[10px] font-bold ${isMacAcik ? 'text-emerald-300' : 'text-slate-500'}`}>{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)} | {mac.kategori_adi}</div>
                                                                <div className="font-black mt-0.5 leading-tight">{mac.ev_sahibi} <span className={isMacAcik ? 'text-emerald-400' : 'text-slate-400'}>vs</span> {mac.misafir_takim}</div>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <span className={`px-2 py-1 rounded text-[10px] font-black tracking-widest ${mac.skor_girildi ? (isMacAcik ? 'bg-emerald-800 text-emerald-200' : 'bg-green-100 text-green-700 border border-green-200') : (isMacAcik ? 'bg-slate-800 text-slate-400' : 'bg-slate-200 text-slate-500 border border-slate-300')}`}>
                                                                    {mac.skor_girildi && mac.ev_sahibi_skor !== null ? `${mac.ev_sahibi_skor} - ${mac.misafir_skor}` : 'SKOR YOK'}
                                                                </span>
                                                                <span className={`transition-transform text-lg ${isMacAcik ? 'rotate-180 text-emerald-400' : 'text-slate-400'}`}>▼</span>
                                                            </div>
                                                        </button>

                                                        {/* Detaylı Görev Kartı */}
                                                        {isMacAcik && (
                                                            <div className="p-3 bg-slate-50 border-t border-slate-200 animate-fade-in-down">
                                                                <div className="transform scale-[0.98] origin-top">
                                                                    {renderOrjinalGorevKarti(mac, true)}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* 📊 NORMAL LİG İSTATİSTİKLERİ EKRANI 📊 */
                                <>
                                    <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl mb-6 shadow-sm">
                                        <p className="text-blue-800 text-xs font-bold text-center leading-relaxed">💡 Lig isimlerinin üzerine tıklayarak o ligde görev aldığınız tüm maçları listeleyebilir, ardından maçların üzerine tıklayarak skor, hakem ve detaylı görev kartlarına ulaşabilirsiniz.</p>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                                        {renderIstatistikListe(siraliAmatorler, 'AMATÖR LİGLER', amatorCount)}
                                        {renderIstatistikListe(siraliGelisimler, 'GELİŞİM LİGLERİ', gelisimCount)}
                                        {renderIstatistikListe(siraliKadinlar, 'KADIN FUTBOL LİGLERİ', kadinCount)}
                                        {renderIstatistikListe(siraliProflar, 'PROFESYONEL LİGLER', profCount)}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </main>
            );
        } else if (gercekAktifEkran === 'bultenArama') {
            ekranIcerigi = (
                <main className="min-h-screen bg-slate-100 flex flex-col font-sans">
                    {renderOrtakHeader(true)}
                    <div className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-6 overflow-y-auto">
                        <div className="bg-slate-800 rounded-xl shadow-md mb-6 border-b-4 border-slate-600 overflow-hidden"><button onClick={() => setAramaTuruAcik(!aramaTuruAcik)} className="w-full p-5 flex justify-between items-center hover:bg-slate-700 transition-colors"><h4 className="text-lg md:text-xl font-black text-white tracking-wide flex items-center gap-2">🔍 SAHA VE GÖREV İSTİHBARATI</h4><span className="text-slate-300 text-xl">{aramaTuruAcik ? '▲' : '▼'}</span></button>
                            {aramaTuruAcik && (
                                <div className="p-4 md:p-6 bg-slate-50 border-t border-slate-200 space-y-4 animate-fade-in-down">
                                    <div><label className="block text-xs font-bold text-slate-600 tracking-wider mb-2">SAHA KOMİSERİ ADI</label><input list="komiser-listesi" type="text" placeholder="Komiser arayın..." value={aramaKomiser} onChange={(e: any) => setAramaKomiser(e.target.value)} className="w-full bg-white border-2 border-slate-300 text-slate-800 px-4 py-3 rounded-lg focus:outline-none focus:border-slate-500 transition-colors text-sm font-bold" /><datalist id="komiser-listesi">{siraliKomiserler.map((k: any, i: number) => <option key={`kom-${i}`} value={k.ad_soyad || ''} />)}</datalist></div>
                                    <div><label className="block text-xs font-bold text-slate-600 tracking-wider mb-2">SAHA ADI</label><input list="saha-listesi" type="text" placeholder="Saha arayın..." value={aramaSaha} onChange={(e: any) => setAramaSaha(e.target.value)} className="w-full bg-white border-2 border-slate-300 text-slate-800 px-4 py-3 rounded-lg focus:outline-none focus:border-slate-500 transition-colors text-sm font-bold" /><datalist id="saha-listesi">{siraliSahalar.map((saha: any, i: number) => <option key={`sah-${i}`} value={saha as string} />)}</datalist></div>
                                    <div><label className="block text-xs font-bold text-slate-600 tracking-wider mb-2">TAKIM VEYA LİG ADI</label><input list="takim-listesi" type="text" placeholder="Takım veya lig arayın..." value={aramaTakim} onChange={(e: any) => setAramaTakim(e.target.value)} className="w-full bg-white border-2 border-slate-300 text-slate-800 px-4 py-3 rounded-lg focus:outline-none focus:border-slate-500 transition-colors text-sm font-bold" /><datalist id="takim-listesi">{siraliTakimlar.map((takim: any, i: number) => <option key={`tak-${i}`} value={takim as string} />)}</datalist></div>
                                    
                                    {/* 🔥 SÜPER ADMİNLER İÇİN GİZLİ HAKEM/GÖZLEMCİ ARAMA 🔥 */}
                                    {(String(seciliKomiser?.komiser_id) === 'mankoman' || String(seciliKomiser?.komiser_id).startsWith('admin') || String(seciliKomiser?.komiser_id).includes('35262735')) && (
                                        <div className="animate-fade-in-down">
                                            <label className="block text-xs font-bold text-indigo-600 tracking-wider mb-2">HAKEM / GÖZLEMCİ ADI (SÜPER ADMİN ÖZEL)</label>
                                            <input type="text" placeholder="Tüm sezon arşivinde hakem veya gözlemci arayın..." value={aramaHakem} onChange={(e: any) => setAramaHakem(e.target.value)} className="w-full bg-indigo-50 border-2 border-indigo-200 text-indigo-900 px-4 py-3 rounded-lg focus:outline-none focus:border-indigo-500 transition-colors text-sm font-bold shadow-inner" />
                                        </div>
                                    )}

                                    {(aramaKomiser || aramaSaha || aramaTakim || aramaHakem) && (<div className="pt-2 text-right"><button onClick={() => { setAramaKomiser(''); setAramaSaha(''); setAramaTakim(''); setAramaHakem(''); setAcikAramaMacId(null); } } className="text-slate-500 hover:text-slate-800 text-xs tracking-widest font-black transition-colors bg-white px-3 py-1.5 rounded border border-slate-300 shadow-sm">FİLTRELERİ TEMİZLE</button></div>)}
                                </div>
                            )}
                        </div>
                        <div className="space-y-3">
                            {filtrelenmisMaclar.length === 0 ? (<div className="text-center bg-white p-8 rounded-xl shadow-sm text-slate-500 font-bold text-sm border border-slate-200">Aramanızla eşleşen müsabaka bulunamadı.</div>) : (
                                filtrelenmisMaclar.map((mac: any, idx: number) => {
                                    const safeKomiserler = Array.isArray(tumKomiserler) ? tumKomiserler : [];
                                    const komiserIsim = safeKomiserler.find((k: any) => String(k.komiser_id) === String(mac?.komiser_id))?.ad_soyad || "KOMİSER ATANMADI";
                                    const isAcik = acikAramaMacId === mac.id;
                                    const mZaman = macZamaniBul(mac);
                                    const gunlerTr = ['PAZAR', 'PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ'];
                                    const gunIsmi = mZaman > 0 ? gunlerTr[new Date(mZaman).getDay()] : '';
                                    return (
                                        <div key={mac.id || `arama-${idx}`} className="bg-white border-l-4 border-slate-800 shadow-sm rounded-r-xl overflow-hidden transition-all hover:shadow-md border-y border-r border-slate-200">
                                            <button onClick={() => setAcikAramaMacId(isAcik ? null : mac.id)} className="w-full text-left p-3 md:p-4 flex justify-between items-center hover:bg-slate-50 focus:outline-none">
                                                <div className="flex-1 pr-2">
                                                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                                        <span className="bg-slate-100 text-slate-700 border border-slate-300 text-[9px] px-2 py-0.5 rounded font-black tracking-wider">{formatMacKodu(mac?.mac_kodu)}</span>
                                                        <span className="bg-blue-50 text-blue-800 border border-blue-200 text-[10px] px-2 py-0.5 rounded font-black tracking-wider">📅 {guvenliTarih(mac?.tarih)}{gunIsmi ? ` ${gunIsmi}` : ''}{mac?.saat ? ` • ${guvenliSaat(mac?.saat)}` : ''}</span>
                                                        <span className="text-slate-600 text-[10px] font-black tracking-widest">{turkceBuyukHarf(mac?.kategori_adi || '-')}</span>
                                                    </div>
                                                    <span className="font-black text-slate-900 text-sm md:text-base leading-tight block">{turkceBuyukHarf(mac?.ev_sahibi || '-')} <span className="text-slate-400 font-medium mx-1">vs</span> {turkceBuyukHarf(mac?.misafir_takim || '-')}</span>
                                                    <div className="text-[10px] md:text-xs text-slate-500 font-bold mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                        <span>📍 {turkceBuyukHarf(mac?.saha || '-')}</span>
                                                        <span>•</span>
                                                        <span className="text-slate-700">👨‍✈️ {turkceBuyukHarf(komiserIsim)}</span>
                                                    </div>
                                                </div>
                                                <span className={`text-slate-400 text-xl leading-none transition-transform ${isAcik ? 'rotate-180 text-slate-800' : ''}`}>▼</span>
                                            </button>
                                            {isAcik && (
                                                <div className="p-3 md:p-4 border-t border-slate-200 bg-slate-50 animate-fade-in-down">
                                                    <div className="mb-4 flex flex-col bg-white p-3 rounded-lg border border-slate-300 shadow-sm">
                                                        <span className="text-[9px] md:text-[10px] text-slate-500 mb-1 font-bold tracking-wider">MÜSABAKA SAHA KOMİSERİ</span>
                                                        <span className="font-black text-slate-900 text-sm md:text-base">{turkceBuyukHarf(komiserIsim)}</span>
                                                    </div>
                                                    <div className="transform scale-[0.98] origin-top">
                                                        {renderOrjinalGorevKarti(mac, true)}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </main>
            );
        } else {
            ekranIcerigi = (
                <div className="min-h-screen flex items-center justify-center bg-slate-100 font-sans">
                    <div className="text-center">
                        <h1 className="text-2xl font-black text-slate-800 mb-2">SİSTEM YÜKLENİYOR...</h1>
                        <div className="w-8 h-8 border-4 border-red-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                    </div>
                </div>
            );
        }

        // ==========================================
        // TÜM EKRANLARIN VE ORTAK MODALLARIN ÇIKTISI
        // ==========================================
        return (
            <Fragment>
                {ekranIcerigi}
                <GonderimAnimasyonModal
                    durum={gonderimAnimasyon}
                    onKapat={() => {
                        const tamamlananMac = komiserMaclari.find((m: any) => m.id === acikSkorMacId);
                        if (tamamlananMac && gorevTamamlandiMi(tamamlananMac)) {
                            skorFormunuSifirla();
                        }
                        setGonderimAnimasyon(null);
                    }}
                />
                {sifremiUnuttumAcik && (
                    <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-fade-in-up border border-slate-300 p-6 relative">
                            <button onClick={() => setSifremiUnuttumAcik(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-800 text-xl font-black transition-colors">✕</button>
                            <h2 className="text-lg font-black text-slate-800 tracking-widest mb-2 border-b border-slate-200 pb-2 flex items-center gap-2"><span className="text-2xl">📩</span> ŞİFRE TALEBİ</h2>
                            <p className="text-[10px] text-slate-500 font-bold mb-4 leading-relaxed">Şifrenizi unuttuysanız aşağıdaki alana sicil numaranızı girerek yönetime talep gönderebilirsiniz. Yeni şifreniz yönetici tarafından belirlenecektir.</p>

                            <form onSubmit={sifreTalebiGonder} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">Sicil Numaranız</label>
                                    <input type="text" value={unuttumSicil} onChange={(e: any) => setUnuttumSicil(e.target.value)} className="w-full border-2 border-slate-200 rounded-lg p-3 text-center text-lg font-black tracking-widest focus:border-red-500 focus:outline-none" required placeholder="Örn: 35..." />
                                </div>
                                <button type="submit" disabled={talepGonderiliyor} className="w-full bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-black py-3 rounded-lg transition-colors text-sm shadow-md mt-2 flex justify-center items-center gap-2">
                                    {talepGonderiliyor ? 'İLETİLİYOR...' : 'YÖNETİME TALEP GÖNDER'}
                                </button>
                            </form>
                        </div>
                    </div>
                )}
                {sifreDegistirAcik && (
                    <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-fade-in-up border border-slate-300 p-6">
                            <h2 className="text-lg font-black text-slate-800 tracking-widest mb-4 border-b border-slate-200 pb-2">ŞİFREYİ DEĞİŞTİR</h2>
                            <form onSubmit={sifreDegistirSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">Mevcut Şifreniz</label>
                                    <input type="password" value={eskiSifre} onChange={(e: any) => setEskiSifre(e.target.value)} maxLength={8} className="w-full border-2 border-slate-200 rounded-lg p-3 text-center text-xl font-black tracking-widest focus:border-blue-500 focus:outline-none" required />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">Yeni Şifreniz (4 Haneli Rakam)</label>
                                    <input type="password" value={yeniSifre} onChange={(e: any) => setYeniSifre(e.target.value)} maxLength={8} pattern="\d{4}" className="w-full border-2 border-slate-200 rounded-lg p-3 text-center text-xl font-black tracking-widest focus:border-blue-500 focus:outline-none" required />
                                </div>
                                <div className="flex gap-3 mt-6">
                                    <button type="button" onClick={() => setSifreDegistirAcik(false)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-3 rounded-lg transition-colors text-sm">İptal</button>
                                    <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors text-sm shadow-md">Kaydet</button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                {/* 🔥 GÜNCELLENEN YENİ STATÜ MODALI (AKORDİYONLU) 🔥 */}
                {statuModalAcik && (
                    <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-slate-50 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl animate-fade-in-up border border-slate-300 flex flex-col">
                            <div className="bg-emerald-700 p-4 flex justify-between items-center shadow-md shrink-0">
                                <h2 className="text-white font-black tracking-widest text-base md:text-lg uppercase">MÜSABAKA STATÜLERİ VE KURALLAR</h2>
                                <button onClick={() => { setStatuModalAcik(false); setAcikStatuAkordiyon(null); } } className="text-emerald-200 hover:text-white font-bold text-2xl leading-none transition-colors">✕</button>
                            </div>

                            {/* STATÜ SEKMELERİ */}
                            <div className="flex bg-white border-b border-slate-300 shrink-0">
                                <button onClick={() => { setAcikStatuKategori('gelisim'); setAcikStatuAkordiyon(null); } } className={`flex-1 py-3 px-2 font-black uppercase text-[10px] md:text-xs tracking-wider transition-all ${acikStatuKategori === 'gelisim' ? 'bg-emerald-50 text-emerald-700 border-b-4 border-emerald-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>2026-2027 TFF GELİŞİM LİGİ STATÜLERİ</button>
                                <button onClick={() => { setAcikStatuKategori('amator'); setAcikStatuAkordiyon(null); } } className={`flex-1 py-3 px-2 font-black uppercase text-[10px] md:text-xs tracking-wider transition-all ${acikStatuKategori === 'amator' ? 'bg-blue-50 text-blue-700 border-b-4 border-blue-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>2026-2027 AMATÖR LİG STATÜLERİ</button>
                                <button onClick={() => { setAcikStatuKategori('kadin'); setAcikStatuAkordiyon(null); } } className={`flex-1 py-3 px-2 font-black uppercase text-[10px] md:text-xs tracking-wider transition-all ${acikStatuKategori === 'kadin' ? 'bg-purple-50 text-purple-700 border-b-4 border-purple-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>2026-2027 TFF KADINLAR LİGLERİ</button>
                            </div>

                            {/* STATÜ LİSTESİ İÇERİĞİ (AKORDİYON SİSTEMİ) */}
                            <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar">
                                {(() => {
                                    const filtrelenmis = tumStatuler.filter((s: any) => {
                                        const kat = getAnaKategori(s.kategori_anahtar);
                                        return kat === acikStatuKategori;
                                    });

                                    if (filtrelenmis.length === 0) {
                                        return (
                                            <div className="text-center py-10">
                                                <p className="text-slate-500 font-bold uppercase tracking-widest text-sm">Bu kategoriye ait statü henüz sisteme girilmemiştir.</p>
                                                <p className="text-slate-400 text-xs mt-2">Şube Yönetimi tarafından eklendiğinde burada görünecektir.</p>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div className="space-y-3">
                                            {filtrelenmis.sort((a, b) => String(a?.kategori_anahtar || '').localeCompare(String(b?.kategori_anahtar || ''), 'tr-TR')).map((st: any, idx: number) => {
                                                const isAcik = acikStatuAkordiyon === st.id;

                                                return (
                                                    <div key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm transition-all duration-300">
                                                        {/* AKORDİYON BAŞLIĞI */}
                                                        <button
                                                            onClick={() => setAcikStatuAkordiyon(isAcik ? null : st.id)}
                                                            className={`w-full px-4 py-4 flex justify-between items-center transition-colors focus:outline-none ${isAcik ? 'bg-slate-900' : 'bg-slate-800 hover:bg-slate-700'}`}
                                                        >
                                                            <h3 className="text-white font-black uppercase tracking-wider text-sm text-left">{acikStatuKategori === 'amator' ? (aktifSehir === 'izmir' ? 'İZMİR' : turkceBuyukHarf(aktifSehir)) + ' ' : ''}{st.baslik || st.kategori_anahtar}</h3>
                                                            <span className={`text-emerald-400 font-black text-xl transform transition-transform duration-300 ${isAcik ? 'rotate-180' : ''}`}>▼</span>
                                                        </button>

                                                        {/* AKORDİYON İÇERİĞİ (AÇILAN KISIM) */}
                                                        {isAcik && (
                                                            <div className="p-4 bg-slate-50 border-t border-slate-200 animate-fade-in-down">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">🏃 Yaş Sınırı</span><span className="font-bold text-sm text-slate-800">{st.yas_siniri || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">⏱️ Müsabaka Süresi</span><span className="font-black text-sm text-blue-700">{st.sure || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">☕ Devre Arası</span><span className="font-bold text-sm text-slate-800">{st.devre_arasi || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">🔄 Oyuncu Değişikliği</span><span className="font-bold text-sm text-slate-800">{st.degisiklik || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">⚽ Top Numarası</span><span className="font-black text-sm text-amber-600">{st.top || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">⚖️ Hakem Sayısı</span><span className="font-bold text-sm text-slate-800">{st.hakem || '-'}</span></div>
                                                                    <div className="bg-white p-3 rounded border border-slate-200 shadow-sm md:col-span-2"><span className="block text-[10px] text-slate-500 font-bold mb-1 uppercase">⚔️ Beraberlik Durumu</span><span className="font-bold text-sm text-slate-800">{st.beraberlik || '-'}</span></div>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                )}

                {/* 🔥 YENİ STATÜ VE ANAYASA PENCERESİ (KOMİSER EKRANI) 🔥 */}
                {acikStatu && (
                    <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in-up">
                        <div className="bg-slate-900 border-2 border-indigo-500 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"></div>

                            {/* BAŞLIK */}
                            <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center shrink-0">
                                <h2 className="text-base md:text-xl font-black text-indigo-400 tracking-widest uppercase flex items-center gap-2">
                                    <span className="text-2xl">📜</span> {getAnaKategori(acikStatu.kategori_anahtar) === 'amator' ? (aktifSehir === 'izmir' ? 'İZMİR' : turkceBuyukHarf(aktifSehir)) + ' ' : ''}{acikStatu.baslik || acikStatu.kategori_anahtar}
                                </h2>
                                <button onClick={() => setAcikStatu(null)} className="text-slate-400 hover:text-white font-bold text-3xl leading-none transition-colors">✕</button>
                            </div>

                            {/* İÇERİK (4 BÖLÜMLÜ PROFESYONEL TASARIM) */}
                            <div className="p-4 md:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-6 bg-[#0f172a]">

                                {/* 1. KADRO VE OYUNCU SAYILARI */}
                                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden shadow-md">
                                    <h3 className="bg-emerald-900/30 text-emerald-400 font-black text-xs uppercase tracking-widest p-3 border-b border-slate-700/50 flex items-center gap-2">
                                        <span className="text-lg">👥</span> 1. KADRO VE OYUNCU KURALLARI
                                    </h3>
                                    <div className="p-3 grid grid-cols-2 md:grid-cols-4 gap-3">
                                        <div className="bg-slate-900 p-2 rounded-lg border border-slate-700 text-center"><div className="text-[9px] text-slate-400 font-bold mb-1">OYUNCU SAYISI</div><div className="font-black text-white text-lg">{acikStatu.oyuncu_sayisi || '-'}</div></div>
                                        <div className="bg-slate-900 p-2 rounded-lg border border-slate-700 text-center"><div className="text-[9px] text-slate-400 font-bold mb-1">YEDEK OYUNCU</div><div className="font-black text-white text-lg">{acikStatu.yedek_oyuncu_sayisi || '-'}</div></div>
                                        <div className="bg-emerald-950/30 p-2 rounded-lg border border-emerald-900/50 text-center"><div className="text-[9px] text-emerald-500 font-bold mb-1">EN AZ ÇIKIŞ (BAŞLAMA)</div><div className="font-black text-emerald-400 text-lg">{acikStatu.en_az_oyuncu_sahaya_cikis || '-'}</div></div>
                                        <div className="bg-red-950/30 p-2 rounded-lg border border-red-900/50 text-center"><div className="text-[9px] text-red-500 font-bold mb-1">TATİL OLMA SINIRI</div><div className="font-black text-red-500 text-lg">{acikStatu.en_az_oyuncu_tatil || '-'}</div></div>
                                    </div>
                                </div>

                                {/* 2. MAÇ BİLGİLERİ */}
                                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden shadow-md">
                                    <h3 className="bg-blue-900/30 text-blue-400 font-black text-xs uppercase tracking-widest p-3 border-b border-slate-700/50 flex items-center gap-2">
                                        <span className="text-lg">⏱️</span> 2. MÜSABAKA BİLGİLERİ
                                    </h3>
                                    <div className="p-4 grid grid-cols-2 gap-x-4 gap-y-3">
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2"><span className="text-[10px] text-slate-400 font-bold">MÜSABAKA SÜRESİ</span><span className="font-black text-white text-sm">{acikStatu.sure || '-'}</span></div>
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2"><span className="text-[10px] text-slate-400 font-bold">DEVRE ARASI</span><span className="font-black text-white text-sm">{acikStatu.devre_arasi || '-'}</span></div>
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2"><span className="text-[10px] text-slate-400 font-bold">HAKEM SAYISI</span><span className="font-black text-white text-sm">{acikStatu.hakem || '-'}</span></div>
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2"><span className="text-[10px] text-emerald-500 font-bold">GÖZLEMCİ</span><span className="font-black text-emerald-400 text-sm">{acikStatu.gozlemci || 'YOK'}</span></div>
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2"><span className="text-[10px] text-slate-400 font-bold">TOP NO</span><span className="font-black text-white text-sm">{acikStatu.top || '-'}</span></div>
                                        <div className="flex justify-between items-center border-b border-slate-700/50 pb-2 col-span-2"><span className="text-[10px] text-slate-400 font-bold">SAHA ÖLÇÜSÜ</span><span className="font-black text-white text-sm">{acikStatu.saha_olcusu || '-'}</span></div>
                                        <div className="flex justify-between items-center col-span-2"><span className="text-[10px] text-amber-500 font-bold">UZATMA / PENALTI DURUMU</span><span className="font-black text-amber-400 text-sm text-right">{acikStatu.beraberlik || '-'}</span></div>
                                    </div>
                                </div>

                                {/* 3. DEĞİŞİKLİK */}
                                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden shadow-md">
                                    <h3 className="bg-amber-900/30 text-amber-500 font-black text-xs uppercase tracking-widest p-3 border-b border-slate-700/50 flex items-center gap-2">
                                        <span className="text-lg">🔄</span> 3. OYUNCU DEĞİŞİKLİĞİ
                                    </h3>
                                    <div className="p-3 space-y-3">
                                        <div><span className="block text-[10px] text-slate-400 font-bold mb-1">DEĞİŞİKLİK UYGULAMASI</span><div className="bg-slate-900 p-3 rounded-lg border border-slate-700 text-white text-sm font-medium">{acikStatu.degisiklik_uygulamasi || '-'}</div></div>
                                        <div><span className="block text-[10px] text-slate-400 font-bold mb-1">OYUNCU DEĞİŞİKLİK SAYISI</span><div className="bg-slate-900 p-3 rounded-lg border border-slate-700 text-white text-sm font-medium">{acikStatu.degisiklik || '-'}</div></div>
                                    </div>
                                </div>

                                {/* 4. YAŞ VE YABANCI */}
                                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden shadow-md">
                                    <h3 className="bg-purple-900/30 text-purple-400 font-black text-xs uppercase tracking-widest p-3 border-b border-slate-700/50 flex items-center gap-2">
                                        <span className="text-lg">⚠️</span> 4. YAŞ SINIRI VE YABANCI KURALI
                                    </h3>
                                    <div className="p-3 space-y-3">
                                        <div><span className="block text-[10px] text-slate-400 font-bold mb-1">YABANCI OYUNCU DURUMU</span><div className="bg-slate-900 p-3 rounded-lg border border-slate-700 text-white font-black">{acikStatu.yabanci_oyuncu || '-'}</div></div>
                                        <div><span className="block text-[10px] text-slate-400 font-bold mb-1">OYUNCU YAŞ ARALIĞI DETAYI</span><div className="bg-slate-900 p-4 rounded-lg border border-slate-700 text-white text-sm font-serif leading-relaxed whitespace-pre-wrap">{acikStatu.yas_siniri || '-'}</div></div>
                                    </div>
                                </div>

                            </div>

                            {/* ALT BUTON */}
                            <div className="p-4 bg-slate-950 border-t border-slate-800 shrink-0">
                                <button onClick={() => setAcikStatu(null)} className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-black py-4 rounded-xl uppercase tracking-widest transition-colors shadow-lg flex items-center justify-center gap-2">
                                    <span>✅</span> ANLADIM, KAPAT
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {arsivTamEkranMac && (
                    <div className="fixed inset-0 bg-black/90 z-[120] flex flex-col backdrop-blur-sm">
                        <div className="bg-slate-900 p-4 border-b border-slate-700 flex justify-between items-center shrink-0 shadow-lg">
                            <h2 className="text-xs md:text-lg font-black text-white tracking-widest truncate flex-1 pr-4">📄 TFF RAPORU: {turkceBuyukHarf(arsivTamEkranMac.ev_sahibi)} <span className="font-medium text-slate-400">vs</span> {turkceBuyukHarf(arsivTamEkranMac.misafir_takim)}</h2>
                            <div className="flex items-center gap-3 shrink-0">
                                <button onClick={() => tffTutanakIndir(arsivTamEkranMac, 'arsiv-tam')} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 md:px-4 md:py-2 rounded text-[10px] md:text-xs font-bold tracking-widest shadow-lg flex items-center gap-2 transition-colors">📸 İNDİR</button>
                                <button onClick={() => setArsivTamEkranMac(null)} className="text-slate-400 hover:text-red-500 font-bold text-2xl md:text-3xl leading-none transition-colors">✕</button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-auto bg-slate-300 p-2 md:p-8 flex justify-center items-start custom-scrollbar">
                            <div className="shadow-2xl bg-white w-full max-w-none md:max-w-max transform origin-top mx-auto">
                                {renderTffRaporu(arsivTamEkranMac, 'arsiv-tam')}
                            </div>
                        </div>
                    </div>
                )}

                {tamEkranBordroAy && (
                    <div className="fixed inset-0 bg-black/90 z-[150] flex flex-col backdrop-blur-sm tff-no-print">
                        <div className="bg-slate-900 p-4 border-b border-slate-700 flex justify-between items-center shrink-0 shadow-lg">
                            <h2 className="text-xs md:text-lg font-black text-white tracking-widest uppercase flex-1 pr-4 flex items-center gap-2"><span className="text-2xl">🖨️</span> BORDRO ÖNİZLEME: {tamEkranBordroAy}</h2>
                            <div className="flex items-center gap-3 shrink-0">
                                <button onClick={bordroIndirYazdir} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 md:px-4 md:py-2 rounded text-[10px] md:text-xs font-bold tracking-widest shadow-lg flex items-center gap-2 transition-colors">🖨️ PDF İNDİR / YAZDIR</button>
                                <button onClick={() => setTamEkranBordroAy(null)} className="text-slate-400 hover:text-red-500 font-bold text-2xl md:text-3xl leading-none transition-colors">✕</button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-auto bg-slate-300 p-2 md:p-8 flex justify-center items-start custom-scrollbar">
                            <div className="shadow-2xl bg-white w-full max-w-[800px] transform origin-top mx-auto">
                                <div id="bordro-print-area" className="w-full bg-white p-6 relative font-sans text-black mobile-zoom">
                                    <style dangerouslySetInnerHTML={{ __html: `@media (max-width: 768px) { .mobile-zoom { zoom: 0.5; } }` }} />

                                    <h1 className="text-center font-bold text-xl uppercase mb-6 tracking-wide">{turkceBuyukHarf(aktifSehir || 'İZMİR')} SAHA KOMİSERLERİ DERNEK BAŞKANLIĞINA</h1>

                                    <table className="w-full text-xs font-bold mb-6 border-collapse border border-black text-left">
                                        <tbody>
                                            <tr><td className="border border-black p-1.5 w-1/4 bg-slate-100/50">ADI SOYADI</td><td className="border border-black p-1.5 w-3/4 uppercase">{turkceBuyukHarf(seciliKomiser?.ad_soyad || '')}</td></tr>
                                            <tr><td className="border border-black p-1.5 bg-slate-100/50">T.C. KİMLİK NO</td><td className="border border-black p-1.5"><input type="text" value={tcKimlik} onChange={e => bankaBilgisiGuncelle('tc', e.target.value)} className="w-full outline-none bg-yellow-50 focus:bg-white print:bg-white" placeholder="Buraya yazınız..." /></td></tr>
                                            <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA</td><td className="border border-black p-1.5"><input type="text" value={bankaAdi} onChange={e => bankaBilgisiGuncelle('banka', e.target.value)} className="w-full outline-none bg-yellow-50 focus:bg-white print:bg-white" placeholder="Örn: İŞ BANKASI" /></td></tr>
                                            <tr><td className="border border-black p-1.5 bg-slate-100/50">ŞUBE KODU</td><td className="border border-black p-1.5"><input type="text" value={subeKodu} onChange={e => bankaBilgisiGuncelle('sube', e.target.value)} className="w-full outline-none bg-yellow-50 focus:bg-white print:bg-white" placeholder="Örn: 3447-YEŞİLYURT" /></td></tr>
                                            <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA HESAP NO</td><td className="border border-black p-1.5"><input type="text" value={hesapNo} onChange={e => bankaBilgisiGuncelle('hesap', e.target.value)} className="w-full outline-none bg-yellow-50 focus:bg-white print:bg-white" placeholder="Hesap no..." /></td></tr>
                                            <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA IBAN NO</td><td className="border border-black p-1.5"><input type="text" value={ibanNo} onChange={e => bankaBilgisiGuncelle('iban', e.target.value)} className="w-full outline-none bg-yellow-50 focus:bg-white print:bg-white" placeholder="TR..." /></td></tr>
                                        </tbody>
                                    </table>

                                    <div className="text-right mb-6 mt-2 tff-no-print">
                                        <button onClick={finansBilgileriniKaydet} disabled={finansKaydediliyor} className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded text-xs font-bold tracking-widest shadow-md transition-colors">
                                            {finansKaydediliyor ? '⚙️ KAYDEDİLİYOR...' : '💾 BİLGİLERİMİ SİSTEME KAYDET'}
                                        </button>
                                    </div>

                                    <div className="text-[10px] mb-8 relative">
                                        <p className="uppercase mb-8">{tamEkranBordroAy.replace('-', '/')} AYIN DA GÖREV ALDIĞIM MAÇ<br />VE YOL ÜCRETLERİ AŞAĞIDAKİ GİBİDİR. TAHSİL EDİLDİĞİNDE YUKARIDAKİ<br />BANKA HESABIMA YATIRILMASINI ARZ EDERİM.</p>
                                        <div className="absolute right-0 top-6 text-center">
                                            <div className="font-bold mb-6">İMZA</div>
                                            <div className="uppercase">{turkceBuyukHarf(seciliKomiser?.ad_soyad || '')}</div>
                                        </div>
                                    </div>

                                    <div className="text-[9px] mb-4 font-bold tracking-tight">
                                        <p>(lütfen tüm açıklamaları okuduktan sonra eksiksiz doldurunuz)</p>
                                        <p>lütfen ay sonlarında veya engeç takip eden ayın 5'ine kadar gönderiniz.</p>
                                        <p>Göndermiyenlerin ücretleri bankada bekletilecek ve bir sonraki ayın ücretleri ile birlikte ödenecektir</p>
                                        <p>Her ayın 1-31 arasındaki müsabakalar yazılacaktır.Diğer aya denk gelen müsabakalar yazılmayacaktır</p>
                                        <br />
                                        <p>1.<span className="text-red-600">PROFESYONEL MÜSABAKALARI EN ÜST BÖLÜME YAZINIZ.ÜCRET ALINDI YSA ALINDI OLARAK BELİRTİNİZ</span></p>
                                        <p>2.)MÜSABAKA NEVİ MUHAKKAK YAZILACAKTIR. (S.L-U-19.1AK.U11 GİBİ)</p>
                                        <p>3.)U14-U13-U11 MÜSABAKALARINDA HARCIRAH ÖDENMEMEKTEDİR.İÇ MAÇ SAYILACAK.<br />DEPLASMANDA BU MAÇLARIN YOL ÜCRETİ DERNEK TARAFINDAN KARŞILANACAKTIR.</p>
                                        <p>4.)HER NEVİDEKİ MÜSABAKALARDA MERKEZ İLÇELERE YOL PARASI YAZMAYINIZ.<br />GÜZELBAHÇE -YELKİYE-MENDERESE -HARMANDALI YA KADAR OLAN MÜSABAKALARA YOL PARASI YAZILMAYACAKTIR</p>
                                        <p>5). ARKA ARKAYA ÇIKILAN 2 ADET U-11 VEYA 2 ADET U-12 MÜSABAKASI TEK MÜSABAKA SAYILIR.</p>
                                    </div>

                                    <h3 className="text-center font-bold text-red-600 text-[11px] mb-1">ÇIKILAN PROFESYONEL MÜSABAKA</h3>
                                    <table className="w-full text-[10px] font-bold border-collapse border border-black text-center mb-8">
                                        <thead className="bg-white">
                                            <tr>
                                                <th className="border border-black p-1 w-8"></th>
                                                <th className="border border-black p-1 w-20">TARİH</th>
                                                <th className="border border-black p-1 text-left">EV SAHİBİ TAKIM</th>
                                                <th className="border border-black p-1 w-24">LİGİ</th>
                                                <th className="border border-black p-1 w-28 text-[8px]">ÜCRET ALINDI / ALINMADI</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(() => {
                                                const seciliMaclar = komiserMaclari.filter(m => getAyYil(m.tarih) === tamEkranBordroAy && m.mac_durumu !== 'iptal_edildi' && isBordroKategori(m.kategori_adi) && isHakedisTamam(m, seciliKomiser)).sort(siralamaFiltresi);
                                                const profMaclar = seciliMaclar.filter(m => getAnaKategori(m.kategori_adi) === 'profesyonel');

                                                if (profMaclar.length === 0) {
                                                    return <tr><td className="border border-black p-1 h-6"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-left"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-slate-400">-</td></tr>;
                                                }

                                                return profMaclar.map((m, i) => (
                                                    <tr key={i}>
                                                        <td className="border border-black p-1"></td>
                                                        <td className="border border-black p-1">{guvenliTarih(m.tarih)}</td>
                                                        <td className="border border-black p-1 text-left uppercase">{turkceBuyukHarf(m.ev_sahibi)}</td>
                                                        <td className="border border-black p-1 uppercase">{turkceBuyukHarf(m.kategori_adi)}</td>
                                                        <td className="border border-black p-0 relative">
                                                            <select value={profUcretDurumlari[m.id] || ''} onChange={(e) => profUcretGuncelle(m.id, e.target.value)} className="w-full text-center outline-none bg-yellow-50 focus:bg-white text-[9px] font-bold cursor-pointer h-full py-1 print:hidden">
                                                                <option value="">-- SEÇ --</option>
                                                                <option value="ALINDI">ALINDI</option>
                                                                <option value="ALINMADI">ALINMADI</option>
                                                            </select>
                                                            <span className="hidden print:block text-[9px] font-black">{profUcretDurumlari[m.id] || ''}</span>
                                                        </td>
                                                    </tr>
                                                ));
                                            })()}
                                        </tbody>
                                    </table>

                                    <table className="w-full text-[10px] font-bold border-collapse border border-black text-center">
                                        <thead className="bg-slate-100">
                                            <tr>
                                                <th className="border border-black p-1 w-8">S.NO</th>
                                                <th className="border border-black p-1 w-20">TARİH</th>
                                                <th className="border border-black p-1 text-left">STAD</th>
                                                <th className="border border-black p-1 w-12">SAAT</th>
                                                <th className="border border-black p-1 w-24">NEVİ</th>
                                                <th className="border border-black p-1 w-24">YOL ÜCRETİ</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(() => {
                                                const seciliMaclar = komiserMaclari.filter(m => getAyYil(m.tarih) === tamEkranBordroAy && m.mac_durumu !== 'iptal_edildi' && isBordroKategori(m.kategori_adi) && isHakedisTamam(m, seciliKomiser)).sort(siralamaFiltresi);
                                                const amatorMaclar = seciliMaclar.filter(m => getAnaKategori(m.kategori_adi) !== 'profesyonel');

                                                if (amatorMaclar.length === 0) {
                                                    return <tr><td className="border border-black p-1 h-6"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-left"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>;
                                                }

                                                return amatorMaclar.map((m, i) => (
                                                    <tr key={i}>
                                                        <td className="border border-black p-1">{i + 1}</td>
                                                        <td className="border border-black p-1">{guvenliTarih(m.tarih)}</td>
                                                        <td className="border border-black p-1 text-left uppercase truncate max-w-[200px]">{turkceBuyukHarf(m.saha)}</td>
                                                        <td className="border border-black p-1">{guvenliSaat(m.saat)}</td>
                                                        <td className="border border-black p-1 uppercase text-[9px] truncate max-w-[100px]">{turkceBuyukHarf(m.kategori_adi)}</td>
                                                        <td className="border border-black p-1"></td>
                                                    </tr>
                                                ));
                                            })()}
                                            <tr>
                                                <td className="border border-black p-1 text-center bg-slate-100/50 text-[9px] font-bold">TOPLAM İÇ MAÇ</td>
                                                <td className="border border-black p-0 text-center relative">
                                                    <select value={icMacDurumlari[tamEkranBordroAy] || ''} onChange={(e) => icMacGuncelle(tamEkranBordroAy, e.target.value)} className="w-full text-center outline-none bg-yellow-50 focus:bg-white text-[10px] font-bold cursor-pointer h-full py-1 print:hidden">
                                                        <option value="">--</option>
                                                        {Array.from({ length: 31 }, (_, i) => <option key={`ic-${i}`} value={i}>{i}</option>)}
                                                    </select>
                                                    <span className="hidden print:block text-[11px] font-black">{icMacDurumlari[tamEkranBordroAy] || ''}</span>
                                                </td>
                                                <td className="border border-black p-1"></td>
                                                <td className="border border-black p-1 text-center bg-slate-100/50 text-[9px] font-bold">TOPLAM DIŞ MAÇ</td>
                                                <td className="border border-black p-0 text-center relative">
                                                    <select value={disMacDurumlari[tamEkranBordroAy] || ''} onChange={(e) => disMacGuncelle(tamEkranBordroAy, e.target.value)} className="w-full text-center outline-none bg-yellow-50 focus:bg-white text-[10px] font-bold cursor-pointer h-full py-1 print:hidden">
                                                        <option value="">--</option>
                                                        {Array.from({ length: 31 }, (_, i) => <option key={`dis-${i}`} value={i}>{i}</option>)}
                                                    </select>
                                                    <span className="hidden print:block text-[11px] font-black">{disMacDurumlari[tamEkranBordroAy] || ''}</span>
                                                </td>
                                                <td className="border border-black p-1"></td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                {/* 🔥 MAÇ ÖNÜ KAYIT MODALI (AJANDA) 🔥 */}
                {macOnuAcikMac && (
                    <div className="fixed inset-0 bg-slate-900/90 z-[200] flex flex-col overflow-hidden animate-fade-in-up md:p-4 tff-no-print">
                        <div className="flex-1 bg-white md:rounded-3xl flex flex-col shadow-2xl relative w-full max-w-2xl mx-auto overflow-hidden">
                            <div className="bg-slate-800 p-4 border-b border-slate-700 flex justify-between items-center shrink-0">
                                <h2 className="text-sm md:text-base font-black text-white tracking-widest uppercase flex items-center gap-2">
                                    <span>📝</span> MAÇ ÖNÜ KAYITLARI
                                </h2>
                                <button type="button" onClick={() => setMacOnuAcikMac(null)} className="text-slate-400 hover:text-white font-bold text-2xl leading-none">✕</button>
                            </div>
                            
                            <form onSubmit={macOnuKaydetSubmit} className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50 custom-scrollbar flex flex-col gap-5">
                                <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-xl text-center shadow-inner">
                                    <span className="block text-[10px] md:text-xs text-blue-600 font-bold mb-0.5 uppercase tracking-widest">
                                        {turkceBuyukHarf(macOnuAcikMac.kategori_adi || 'MÜSABAKA')}
                                    </span>
                                    <span className="text-sm md:text-base font-black text-blue-900 uppercase">
                                        {turkceBuyukHarf(macOnuAcikMac.ev_sahibi)} - {turkceBuyukHarf(macOnuAcikMac.misafir_takim)}
                                    </span>
                                </div>

                                {/* 1. STATÜYE GÖRE TAM SATIR ALT ALTA HAKEM & GÖZLEMCİ LİSTESİ (HERKESTE AKTİF) */}
                                {(() => {
                                    const hakemModu = getHakemGosterimModu(macOnuAcikMac.kategori_adi);

                                    const renderHakemSecici = (tip: 'hakem' | 'gozlemci', alan: 'hakem' | 'y_hakem_1' | 'y_hakem_2' | 'hakem_4' | 'gozlemci', label: string) => {
                                        const deger = macOnuForm[alan] || '';
                                        return (
                                            <div key={alan} className="w-full">
                                                <label className="block text-[10px] md:text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">{label}</label>
                                                <AkilliKisiSecici
                                                    tip={tip}
                                                    deger={deger}
                                                    liste={tip === 'hakem' ? hakemListesi : gozlemciListesi}
                                                    sehir={seciliKomiser?.sehir || aktifSehir || 'izmir'}
                                                    tema="acik"
                                                    onChange={(yeniDeger) => setMacOnuForm({ ...macOnuForm, [alan]: yeniDeger })}
                                                    onYeniKaydedildi={(yeniIsim) => {
                                                        if (tip === 'hakem') {
                                                            setHakemListesi((prev: string[]) =>
                                                                prev.some((x) => aramaNormalize(x) === aramaNormalize(yeniIsim))
                                                                    ? prev
                                                                    : [...prev, yeniIsim].sort((a, b) => a.localeCompare(b, 'tr-TR'))
                                                            );
                                                        } else {
                                                            setGozlemciListesi((prev: string[]) =>
                                                                prev.some((x) => aramaNormalize(x) === aramaNormalize(yeniIsim))
                                                                    ? prev
                                                                    : [...prev, yeniIsim].sort((a, b) => a.localeCompare(b, 'tr-TR'))
                                                            );
                                                        }
                                                    }}
                                                />
                                            </div>
                                        );
                                    };

                                    return (
                                        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3.5">
                                            <h3 className="font-black text-xs md:text-sm text-slate-800 uppercase tracking-widest border-b border-slate-100 pb-2">
                                                HAKEM &amp; GÖZLEMCİ LİSTESİ
                                            </h3>
                                            
                                            {renderHakemSecici("hakem", "hakem", "Orta Hakem")}
                                            
                                            {hakemModu !== 'tek_hakem' && (
                                                <Fragment>
                                                    {renderHakemSecici("hakem", "y_hakem_1", "1. Yardımcı Hakem")}
                                                    {renderHakemSecici("hakem", "y_hakem_2", "2. Yardımcı Hakem")}
                                                </Fragment>
                                            )}

                                            {(hakemModu === 'dort_ve_gozlemci' || hakemModu === 'dort_kutu') && (
                                                renderHakemSecici("hakem", "hakem_4", "4. Hakem")
                                            )}

                                            {(hakemModu === 'uc_ve_gozlemci' || hakemModu === 'dort_ve_gozlemci') && (
                                                renderHakemSecici("gozlemci", "gozlemci", "Müsabaka Gözlemcisi")
                                            )}
                                            
                                            {/* SAĞLIKÇI VE EMNİYET YAN YANA */}
                                            <div className="grid grid-cols-2 gap-3.5 pt-3 border-t border-slate-100">
                                                <div>
                                                    <label className="block text-[10px] md:text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Sağlıkçı (Var/Yok)</label>
                                                    <select value={macOnuForm.saglik} onChange={e => setMacOnuForm({...macOnuForm, saglik: e.target.value})} className="w-full bg-slate-100 border-2 border-slate-300 text-slate-800 font-black px-3 py-2.5 rounded-xl focus:border-blue-500 focus:outline-none uppercase text-xs cursor-pointer shadow-sm transition-colors">
                                                        <option value="" disabled>-- SEÇ --</option>
                                                        <option value="var">VAR</option>
                                                        <option value="yok">YOK</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-[10px] md:text-xs font-bold text-slate-600 mb-1 uppercase tracking-wider">Emniyet (Var/Yok)</label>
                                                    <select value={macOnuForm.guvenlik} onChange={e => setMacOnuForm({...macOnuForm, guvenlik: e.target.value})} className="w-full bg-slate-100 border-2 border-slate-300 text-slate-800 font-black px-3 py-2.5 rounded-xl focus:border-blue-500 focus:outline-none uppercase text-xs cursor-pointer shadow-sm transition-colors">
                                                        <option value="" disabled>-- SEÇ --</option>
                                                        <option value="var">VAR</option>
                                                        <option value="yok">YOK</option>
                                                    </select>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* 2. İHRAÇ KAYITLARI: 35262735 İÇİN TAM IFAB STÜDYO / DİĞER KOMİSERLER İÇİN YALIN FORMA & KULÜBE */}
                                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3.5">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                        <h3 className="font-black text-xs md:text-sm text-slate-800 uppercase tracking-widest flex items-center gap-1.5">
                                            <span className="inline-block w-2.5 h-3.5 bg-red-600 rounded-sm"></span>
                                            <span>{isOnderAslan ? 'İHRAÇLAR VE TUTUMLAR (ÖZEL MOD)' : 'İHRAÇLAR (OPSİYONEL)'}</span>
                                        </h3>
                                        {macOnuForm.mac_onu_ihraclar.length > 0 && (
                                            <span className="bg-red-100 text-red-700 border border-red-200 text-[10px] font-black px-2 py-0.5 rounded-full">
                                                {macOnuForm.mac_onu_ihraclar.length} İHRAÇ
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMacOnuIhracPanel((prev) =>
                                                    prev.acik && prev.duzenlenenId === null
                                                        ? { ...prev, takim: 'ev' }
                                                        : {
                                                              acik: true,
                                                              duzenlenenId: null,
                                                              takim: 'ev',
                                                              kisiTuru: 'futbolcu',
                                                              forma: '',
                                                              gorev: 'TEKNİK SORUMLU',
                                                              dakika: '',
                                                              neden: 'direkt_kirmizi',
                                                              sebep: '',
                                                              sebep_ozel: '',
                                                              tutum: 'sorunsuz',
                                                              tutum_detay: ''
                                                          }
                                                )
                                            }
                                            className={`py-2.5 px-3 rounded-xl font-black text-xs border-2 transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                                                macOnuIhracPanel.acik && macOnuIhracPanel.takim === 'ev'
                                                    ? 'bg-slate-900 text-white border-slate-900'
                                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-300'
                                            }`}
                                        >
                                            <span>➕</span>
                                            <span>EV SAHİBİ İHRAÇ</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMacOnuIhracPanel((prev) =>
                                                    prev.acik && prev.duzenlenenId === null
                                                        ? { ...prev, takim: 'mis' }
                                                        : {
                                                              acik: true,
                                                              duzenlenenId: null,
                                                              takim: 'mis',
                                                              kisiTuru: 'futbolcu',
                                                              forma: '',
                                                              gorev: 'TEKNİK SORUMLU',
                                                              dakika: '',
                                                              neden: 'direkt_kirmizi',
                                                              sebep: '',
                                                              sebep_ozel: '',
                                                              tutum: 'sorunsuz',
                                                              tutum_detay: ''
                                                          }
                                                )
                                            }
                                            className={`py-2.5 px-3 rounded-xl font-black text-xs border-2 transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                                                macOnuIhracPanel.acik && macOnuIhracPanel.takim === 'mis'
                                                    ? 'bg-amber-500 text-slate-950 border-amber-600'
                                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300'
                                            }`}
                                        >
                                            <span>➕</span>
                                            <span>MİSAFİR İHRAÇ</span>
                                        </button>
                                    </div>

                                    {isOnderAslan ? (
                                        /* ===================================================================== */
                                        /* 🔒 SADECE 35262735 (ÖNDER ASLAN) İÇİN AKTİF TAM IFAB İHRAÇ STÜDYOSU     */
                                        /* ===================================================================== */
                                        <Fragment>
                                            {macOnuIhracPanel.acik && (() => {
                                                const aktifSebepListesi = getIhracSebepListesi(macOnuIhracPanel.kisiTuru, macOnuIhracPanel.neden);

                                                const kisiTuruDegistir = (yeniKisiTuru: 'futbolcu' | 'gorevli') => {
                                                    const yeniListe = getIhracSebepListesi(yeniKisiTuru, macOnuIhracPanel.neden);
                                                    const sebepGecerliMi = yeniListe.some((x) => x.deger === macOnuIhracPanel.sebep);
                                                    setMacOnuIhracPanel({
                                                        ...macOnuIhracPanel,
                                                        kisiTuru: yeniKisiTuru,
                                                        sebep: sebepGecerliMi ? macOnuIhracPanel.sebep : ''
                                                    });
                                                };

                                                const kartSekliDegistir = (yeniNeden: '2_sari' | 'direkt_kirmizi') => {
                                                    const yeniListe = getIhracSebepListesi(macOnuIhracPanel.kisiTuru, yeniNeden);
                                                    const sebepGecerliMi = yeniListe.some((x) => x.deger === macOnuIhracPanel.sebep);
                                                    setMacOnuIhracPanel({
                                                        ...macOnuIhracPanel,
                                                        neden: yeniNeden,
                                                        sebep: sebepGecerliMi ? macOnuIhracPanel.sebep : ''
                                                    });
                                                };

                                                return (
                                                    <div className="bg-slate-50 border-2 border-red-300 rounded-xl p-3.5 space-y-3.5 animate-fade-in-down">
                                                        <div className="flex items-center justify-between">
                                                            <span className={`text-[10px] font-black px-2.5 py-1 rounded uppercase tracking-wider ${
                                                                macOnuIhracPanel.takim === 'ev'
                                                                    ? 'bg-slate-900 text-white'
                                                                    : 'bg-amber-400 text-slate-950'
                                                            }`}>
                                                                {macOnuIhracPanel.takim === 'ev'
                                                                    ? `🏠 EV: ${turkceBuyukHarf(macOnuAcikMac.ev_sahibi)}`
                                                                    : `🚌 MİSAFİR: ${turkceBuyukHarf(macOnuAcikMac.misafir_takim)}`}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, acik: false, duzenlenenId: null })}
                                                                className="text-xs font-black text-slate-500 hover:text-red-600 px-2 py-0.5"
                                                            >
                                                                ✕ İPTAL
                                                            </button>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => kisiTuruDegistir('futbolcu')}
                                                                className={`py-2 rounded-lg text-[11px] font-black border ${
                                                                    macOnuIhracPanel.kisiTuru === 'futbolcu'
                                                                        ? 'bg-red-600 text-white border-red-700'
                                                                        : 'bg-white text-slate-600 border-slate-300'
                                                                }`}
                                                            >
                                                                ⚽ FUTBOLCU (FORMA NO)
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => kisiTuruDegistir('gorevli')}
                                                                className={`py-2 rounded-lg text-[11px] font-black border ${
                                                                    macOnuIhracPanel.kisiTuru === 'gorevli'
                                                                        ? 'bg-slate-800 text-white border-slate-900'
                                                                        : 'bg-white text-slate-600 border-slate-300'
                                                                }`}
                                                            >
                                                                👔 KULÜBE / GÖREVLİ
                                                            </button>
                                                        </div>

                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            <div>
                                                                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                                                                    {macOnuIhracPanel.kisiTuru === 'futbolcu' ? 'Forma Numarası' : 'Kulübe Görevi'}
                                                                </label>
                                                                {macOnuIhracPanel.kisiTuru === 'futbolcu' ? (
                                                                    <input
                                                                        type="text"
                                                                        inputMode="numeric"
                                                                        maxLength={2}
                                                                        value={macOnuIhracPanel.forma}
                                                                        onChange={(e) =>
                                                                            setMacOnuIhracPanel({
                                                                                ...macOnuIhracPanel,
                                                                                forma: e.target.value.replace(/[^0-9]/g, '').slice(0, 2)
                                                                            })
                                                                        }
                                                                        placeholder="Örn: 3, 77, 99"
                                                                        className="w-full bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-3 py-2.5 text-sm font-black text-slate-900 text-center outline-none"
                                                                    />
                                                                ) : (
                                                                    <select
                                                                        value={macOnuIhracPanel.gorev}
                                                                        onChange={(e) => setMacOnuIhracPanel({ ...macOnuIhracPanel, gorev: e.target.value })}
                                                                        className="w-full bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-3 py-2.5 text-xs font-black text-slate-900 outline-none"
                                                                    >
                                                                        {KULUBE_IHRAC_GOREVLERI.map((grv) => (
                                                                            <option key={grv} value={grv}>{grv}</option>
                                                                        ))}
                                                                    </select>
                                                                )}
                                                            </div>

                                                            <div>
                                                                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                                                                    İhraç Dakikası
                                                                </label>
                                                                <div className="flex gap-1.5">
                                                                    <input
                                                                        type="text"
                                                                        maxLength={6}
                                                                        value={macOnuIhracPanel.dakika}
                                                                        onChange={(e) =>
                                                                            setMacOnuIhracPanel({
                                                                                ...macOnuIhracPanel,
                                                                                dakika: turkceBuyukHarf(e.target.value).replace(/[^0-9+DAMS]/g, '')
                                                                            })
                                                                        }
                                                                        placeholder="Örn: 68 veya 90+3"
                                                                        className="flex-1 min-w-0 bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-2.5 py-2.5 text-sm font-black text-slate-900 text-center outline-none"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, dakika: 'DA' })}
                                                                        className={`px-2.5 rounded-xl text-[10px] font-black border-2 shrink-0 ${
                                                                            macOnuIhracPanel.dakika === 'DA'
                                                                                ? 'bg-amber-500 text-slate-950 border-amber-600'
                                                                                : 'bg-white text-slate-700 border-slate-300'
                                                                        }`}
                                                                    >
                                                                        DA
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, dakika: 'MS' })}
                                                                        className={`px-2.5 rounded-xl text-[10px] font-black border-2 shrink-0 ${
                                                                            macOnuIhracPanel.dakika === 'MS'
                                                                                ? 'bg-red-600 text-white border-red-700'
                                                                                : 'bg-white text-slate-700 border-slate-300'
                                                                        }`}
                                                                    >
                                                                        MS
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                                                                Kart / İhraç Şekli
                                                            </label>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => kartSekliDegistir('2_sari')}
                                                                    className={`py-2.5 px-2 rounded-xl text-xs font-black border-2 transition-all ${
                                                                        macOnuIhracPanel.neden === '2_sari'
                                                                            ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                                                                            : 'bg-white text-slate-600 border-slate-300'
                                                                    }`}
                                                                >
                                                                    🟨🟥 2. SARIDAN KIRMIZI
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => kartSekliDegistir('direkt_kirmizi')}
                                                                    className={`py-2.5 px-2 rounded-xl text-xs font-black border-2 transition-all ${
                                                                        macOnuIhracPanel.neden === 'direkt_kirmizi'
                                                                            ? 'bg-red-600 text-white border-red-700 shadow-sm'
                                                                            : 'bg-white text-slate-600 border-slate-300'
                                                                    }`}
                                                                >
                                                                    🟥 DİREKT KIRMIZI
                                                                </button>
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label className="block text-[10px] font-black text-slate-700 uppercase mb-1">
                                                                {macOnuIhracPanel.neden === '2_sari'
                                                                    ? `2. Sarı Kart Sebebi (${macOnuIhracPanel.kisiTuru === 'futbolcu' ? 'Futbolcu' : 'Kulübe Görevlisi'})`
                                                                    : `Direkt Kırmızı Kart Sebebi (${macOnuIhracPanel.kisiTuru === 'futbolcu' ? 'Futbolcu' : 'Kulübe Görevlisi'})`}
                                                            </label>
                                                            <select
                                                                value={macOnuIhracPanel.sebep}
                                                                onChange={(e) => setMacOnuIhracPanel({ ...macOnuIhracPanel, sebep: e.target.value })}
                                                                className="w-full bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-3 py-2.5 text-xs font-black text-slate-800 outline-none cursor-pointer"
                                                            >
                                                                <option value="">
                                                                    {macOnuIhracPanel.neden === '2_sari'
                                                                        ? '-- 2. Sarı Kart Sebebini Seçin (Opsiyonel) --'
                                                                        : '-- Direkt Kırmızı Kart Sebebini Seçin (Opsiyonel) --'}
                                                                </option>
                                                                {aktifSebepListesi.map((sec) => (
                                                                    <option key={sec.deger} value={sec.deger}>
                                                                        {sec.etiket}
                                                                    </option>
                                                                ))}
                                                            </select>

                                                            {macOnuIhracPanel.sebep === 'ozel_sebep' && (
                                                                <input
                                                                    type="text"
                                                                    value={macOnuIhracPanel.sebep_ozel}
                                                                    onChange={(e) => setMacOnuIhracPanel({ ...macOnuIhracPanel, sebep_ozel: e.target.value })}
                                                                    placeholder="Örn: Topu kasten tribün dışına vurması / Yardımcı hakeme el kol hareketi..."
                                                                    className="mt-2 w-full bg-white border-2 border-amber-400 focus:border-red-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none"
                                                                />
                                                            )}
                                                        </div>

                                                        <div className="pt-2 border-t border-slate-200">
                                                            <label className="block text-[10px] font-black text-red-700 uppercase tracking-wider mb-1.5">
                                                                İhraç Sonrası Hal, Tavır ve Tutumlar
                                                            </label>
                                                            <div className="grid grid-cols-2 gap-1.5">
                                                                {[
                                                                    { kod: 'sorunsuz', etiket: '✅ Sorunsuz Terk Etti', tamSatir: false },
                                                                    { kod: 'itiraz_gecikmeli', etiket: '⚠️ İtiraz / Geç Çıktı', tamSatir: false },
                                                                    { kod: 'hakeme_uzerine_yurume', etiket: '😠 Hakemin Üzerine Yürüdü', tamSatir: false },
                                                                    { kod: 'hakeme_kufur', etiket: '🤬 Hakeme Küfür/Hakaret', tamSatir: false },
                                                                    { kod: 'rakibe_kufur_saldiri', etiket: '💢 Rakibe Küfür/Tepki', tamSatir: false },
                                                                    { kod: 'tribune_tepki', etiket: '📢 Tribüne Küfür/Tepki', tamSatir: false },
                                                                    { kod: 'kulube_tekme_cisim', etiket: '🥾 Kulübeyi/Cismi Tekmeledi', tamSatir: false },
                                                                    { kod: 'saha_disi_cikmadi', etiket: '🚫 Çıkmamakta Direndi', tamSatir: false },
                                                                    { kod: 'ozel', etiket: '✍️ Diğer / Özel Tutum Yaz', tamSatir: true }
                                                                ].map((t) => {
                                                                    const secili = macOnuIhracPanel.tutum === t.kod;
                                                                    return (
                                                                        <button
                                                                            key={t.kod}
                                                                            type="button"
                                                                            onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, tutum: t.kod })}
                                                                            className={`${t.tamSatir ? 'col-span-2' : ''} py-2 px-2.5 rounded-xl text-[11px] font-black border-2 transition-all text-left flex items-center justify-center ${
                                                                                secili
                                                                                    ? t.kod === 'sorunsuz'
                                                                                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                                                                                        : 'bg-slate-900 text-white border-slate-950 shadow-sm'
                                                                                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                                                            }`}
                                                                        >
                                                                            {t.etiket}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>

                                                            {macOnuIhracPanel.tutum !== 'sorunsuz' && (
                                                                <div className="mt-2.5 animate-fade-in-down">
                                                                    <label className="block text-[10px] font-black text-slate-700 uppercase mb-1">
                                                                        {macOnuIhracPanel.tutum === 'hakeme_kufur'
                                                                            ? 'Hakeme Söylediği Söz / Küfür (Otomatik Tırnak İçine Alınır)'
                                                                            : macOnuIhracPanel.tutum === 'rakibe_kufur_saldiri'
                                                                            ? 'Rakibe Söylediği Söz veya Eylem Detayı'
                                                                            : macOnuIhracPanel.tutum === 'tribune_tepki'
                                                                            ? 'Tribüne Söylediği Söz veya Hareket Detayı'
                                                                            : 'Tavır ve Tutum Detayı (Opsiyonel)'}
                                                                    </label>
                                                                    <textarea
                                                                        rows={2}
                                                                        value={macOnuIhracPanel.tutum_detay}
                                                                        onChange={(e) => setMacOnuIhracPanel({ ...macOnuIhracPanel, tutum_detay: e.target.value })}
                                                                        placeholder={
                                                                            macOnuIhracPanel.tutum === 'hakeme_kufur'
                                                                                ? 'Örn: Amına koyayım ben böyle hakemlerin'
                                                                                : macOnuIhracPanel.tutum === 'rakibe_kufur_saldiri'
                                                                                ? 'Örn: Rakip oyuncuya küfür ederek üzerine yürüdü'
                                                                                : macOnuIhracPanel.tutum === 'tribune_tepki'
                                                                                ? 'Örn: Tribündeki seyircilere küfürle karşılık verdi'
                                                                                : macOnuIhracPanel.tutum === 'kulube_tekme_cisim'
                                                                                ? 'Örn: Çıkarken su şişelerini ve yedek kulübesi camını tekmeledi'
                                                                                : 'Yaşanan tavır veya tutumu kısaca yazın...'
                                                                        }
                                                                        className="w-full bg-white border-2 border-red-300 focus:border-red-600 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none resize-none"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-left">
                                                            <span className="block text-[9px] font-black text-amber-800 uppercase tracking-wider mb-0.5">
                                                                📄 Rapora Otomatik Düşecek Cümle:
                                                            </span>
                                                            <p className="text-[11px] font-serif text-slate-800 leading-snug">
                                                                {macOnuIhracCumlesiUret(macOnuAcikMac, {
                                                                    takim: macOnuIhracPanel.takim,
                                                                    forma: macOnuIhracPanel.kisiTuru === 'futbolcu' ? (macOnuIhracPanel.forma.trim() || '?') : macOnuIhracPanel.gorev,
                                                                    dakika: macOnuIhracPanel.dakika.trim(),
                                                                    neden: macOnuIhracPanel.neden,
                                                                    sebep: macOnuIhracPanel.sebep,
                                                                    sebep_ozel: macOnuIhracPanel.sebep_ozel,
                                                                    tutum: macOnuIhracPanel.tutum,
                                                                    tutum_detay: macOnuIhracPanel.tutum_detay
                                                                })}
                                                            </p>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const secilenForma =
                                                                    macOnuIhracPanel.kisiTuru === 'futbolcu'
                                                                        ? macOnuIhracPanel.forma.trim()
                                                                        : macOnuIhracPanel.gorev;
                                                                if (!secilenForma) {
                                                                    alert('⚠️ Lütfen ihraç edilen oyuncunun forma numarasını giriniz.');
                                                                    return;
                                                                }
                                                                const yeniKayit = {
                                                                    id: macOnuIhracPanel.duzenlenenId ?? Date.now(),
                                                                    takim: macOnuIhracPanel.takim,
                                                                    forma: secilenForma,
                                                                    dakika: macOnuIhracPanel.dakika.trim(),
                                                                    neden: macOnuIhracPanel.neden,
                                                                    sebep: macOnuIhracPanel.sebep,
                                                                    sebep_ozel: macOnuIhracPanel.sebep_ozel.trim(),
                                                                    tutum: macOnuIhracPanel.tutum,
                                                                    tutum_detay: macOnuIhracPanel.tutum_detay.trim()
                                                                };
                                                                setMacOnuForm((prev) => ({
                                                                    ...prev,
                                                                    mac_onu_ihraclar:
                                                                        macOnuIhracPanel.duzenlenenId !== null
                                                                            ? prev.mac_onu_ihraclar.map((x) =>
                                                                                  x.id === macOnuIhracPanel.duzenlenenId ? yeniKayit : x
                                                                              )
                                                                            : [...prev.mac_onu_ihraclar, yeniKayit]
                                                                }));
                                                                setMacOnuIhracPanel({
                                                                    ...macOnuIhracPanel,
                                                                    acik: false,
                                                                    duzenlenenId: null,
                                                                    forma: '',
                                                                    dakika: '',
                                                                    sebep: '',
                                                                    sebep_ozel: '',
                                                                    tutum: 'sorunsuz',
                                                                    tutum_detay: ''
                                                                });
                                                            }}
                                                            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs py-3 rounded-xl shadow tracking-wider uppercase"
                                                        >
                                                            {macOnuIhracPanel.duzenlenenId !== null ? '✅ İHRAÇ BİLGİSİNİ GÜNCELLE' : '✅ İHRACI LİSTEYE EKLE'}
                                                        </button>
                                                    </div>
                                                );
                                            })()}

                                            {macOnuForm.mac_onu_ihraclar.length === 0 ? (
                                                !macOnuIhracPanel.acik && (
                                                    <p className="text-[11px] text-slate-400 font-bold text-center py-1">
                                                        Henüz ihraç kaydı eklenmedi. İhraç olduğunda yukarıdaki butonlardan ekleyebilirsiniz.
                                                    </p>
                                                )
                                            ) : (
                                                <div className="space-y-2 pt-1">
                                                    {macOnuForm.mac_onu_ihraclar.map((item) => {
                                                        const isKulube = KULUBE_IHRAC_GOREVLERI.includes(item.forma);
                                                        const dkEtiket =
                                                            item.dakika === 'MS'
                                                                ? 'Maç Sonu'
                                                                : item.dakika === 'DA'
                                                                ? 'Devre Arası'
                                                                : item.dakika
                                                                ? `Dk. ${item.dakika}`
                                                                : 'Dk. -';
                                                        const sebepObj = getIhracSebepBilgisi(item.sebep);
                                                        const sebepKisa =
                                                            item.sebep === 'ozel_sebep'
                                                                ? (item.sebep_ozel || 'Özel Sebep')
                                                                : (sebepObj?.kisa || '');
                                                        const tutumKisa = IHRAC_TUTUM_KISA_ETIKET[item.tutum || 'sorunsuz'] || '';
                                                        return (
                                                            <div
                                                                key={item.id}
                                                                onClick={() =>
                                                                    setMacOnuIhracPanel({
                                                                        acik: true,
                                                                        duzenlenenId: item.id,
                                                                        takim: item.takim,
                                                                        kisiTuru: isKulube ? 'gorevli' : 'futbolcu',
                                                                        forma: isKulube ? '' : item.forma,
                                                                        gorev: isKulube ? item.forma : 'TEKNİK SORUMLU',
                                                                        dakika: item.dakika || '',
                                                                        neden: item.neden || 'direkt_kirmizi',
                                                                        sebep: item.sebep || '',
                                                                        sebep_ozel: item.sebep_ozel || '',
                                                                        tutum: item.tutum || 'sorunsuz',
                                                                        tutum_detay: item.tutum_detay || ''
                                                                    })
                                                                }
                                                                className="flex items-start justify-between gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 cursor-pointer transition-colors"
                                                            >
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                                        <span
                                                                            className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                                                                                item.takim === 'ev'
                                                                                    ? 'bg-slate-900 text-white'
                                                                                    : 'bg-amber-400 text-slate-950'
                                                                            }`}
                                                                        >
                                                                            {item.takim === 'ev' ? 'EV' : 'MİS'}
                                                                        </span>
                                                                        <span className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded shrink-0">
                                                                            {isKulube ? item.forma : `#${item.forma}`}
                                                                        </span>
                                                                        <span className="text-xs font-black text-slate-800">{dkEtiket}</span>
                                                                        <span className="text-[11px] font-bold text-red-700">
                                                                            • {item.neden === '2_sari' ? '2. Sarıdan' : 'Direkt Kırmızı'}
                                                                        </span>
                                                                        {sebepKisa && (
                                                                            <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded truncate max-w-[180px]">
                                                                                {sebepKisa}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="text-[11px] font-bold text-slate-600 mt-1 truncate">
                                                                        <span className={item.tutum && item.tutum !== 'sorunsuz' ? 'text-red-700' : 'text-emerald-700'}>
                                                                            Tutum: {tutumKisa}
                                                                        </span>
                                                                        {item.tutum_detay && (
                                                                            <span className="text-slate-700 italic"> — &quot;{item.tutum_detay}&quot;</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <div className="flex items-center gap-1 shrink-0">
                                                                    <span className="text-[9px] font-black bg-white border border-slate-300 text-slate-700 px-2 py-1 rounded-lg">
                                                                        DÜZENLE
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setMacOnuForm((prev) => ({
                                                                                ...prev,
                                                                                mac_onu_ihraclar: prev.mac_onu_ihraclar.filter((x) => x.id !== item.id)
                                                                            }));
                                                                        }}
                                                                        className="bg-red-100 hover:bg-red-600 text-red-700 hover:text-white font-black text-xs px-2.5 py-1 rounded-lg transition-colors"
                                                                    >
                                                                        ✕
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </Fragment>
                                    ) : (
                                        /* ===================================================================== */
                                        /* 👥 DİĞER TÜM SAHA KOMİSERLERİ İÇİN YALIN İHRAÇ GİRİŞİ (NO/GÖREV + DK)  */
                                        /* ===================================================================== */
                                        <Fragment>
                                            {macOnuIhracPanel.acik && (
                                                <div className="bg-slate-50 border-2 border-slate-300 rounded-xl p-3.5 space-y-3 animate-fade-in-down">
                                                    <div className="flex items-center justify-between">
                                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded uppercase tracking-wider ${
                                                            macOnuIhracPanel.takim === 'ev'
                                                                ? 'bg-slate-900 text-white'
                                                                : 'bg-amber-400 text-slate-950'
                                                        }`}>
                                                            {macOnuIhracPanel.takim === 'ev'
                                                                ? `🏠 EV SAHİBİ: ${turkceBuyukHarf(macOnuAcikMac.ev_sahibi)}`
                                                                : `🚌 MİSAFİR: ${turkceBuyukHarf(macOnuAcikMac.misafir_takim)}`}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, acik: false, duzenlenenId: null })}
                                                            className="text-xs font-black text-slate-500 hover:text-red-600 px-2 py-0.5"
                                                        >
                                                            ✕ KAPAT
                                                        </button>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, kisiTuru: 'futbolcu' })}
                                                            className={`py-2 rounded-lg text-[11px] font-black border ${
                                                                macOnuIhracPanel.kisiTuru === 'futbolcu'
                                                                    ? 'bg-red-600 text-white border-red-700'
                                                                    : 'bg-white text-slate-600 border-slate-300'
                                                            }`}
                                                        >
                                                            ⚽ FUTBOLCU (FORMA NO)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, kisiTuru: 'gorevli' })}
                                                            className={`py-2 rounded-lg text-[11px] font-black border ${
                                                                macOnuIhracPanel.kisiTuru === 'gorevli'
                                                                    ? 'bg-slate-800 text-white border-slate-900'
                                                                    : 'bg-white text-slate-600 border-slate-300'
                                                            }`}
                                                        >
                                                            👔 KULÜBE / GÖREVLİ
                                                        </button>
                                                    </div>

                                                    {/* FORMA / GÖREV + DAKİKA YAN YANA */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                        <div>
                                                            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                                                                {macOnuIhracPanel.kisiTuru === 'futbolcu' ? 'Forma No' : 'Kulübe Görevi'}
                                                            </label>
                                                            {macOnuIhracPanel.kisiTuru === 'futbolcu' ? (
                                                                <input
                                                                    type="text"
                                                                    inputMode="numeric"
                                                                    maxLength={2}
                                                                    value={macOnuIhracPanel.forma}
                                                                    onChange={(e) =>
                                                                        setMacOnuIhracPanel({
                                                                            ...macOnuIhracPanel,
                                                                            forma: e.target.value.replace(/[^0-9]/g, '').slice(0, 2)
                                                                        })
                                                                    }
                                                                    placeholder="Örn: 3, 6"
                                                                    className="w-full bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-3 py-2.5 text-sm font-black text-slate-900 text-center outline-none"
                                                                />
                                                            ) : (
                                                                <select
                                                                    value={macOnuIhracPanel.gorev}
                                                                    onChange={(e) => setMacOnuIhracPanel({ ...macOnuIhracPanel, gorev: e.target.value })}
                                                                    className="w-full bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-3 py-2.5 text-xs font-black text-slate-900 outline-none"
                                                                >
                                                                    {KULUBE_IHRAC_GOREVLERI.map((grv) => (
                                                                        <option key={grv} value={grv}>{grv}</option>
                                                                    ))}
                                                                </select>
                                                            )}
                                                        </div>

                                                        <div>
                                                            <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">
                                                                Dakika
                                                            </label>
                                                            <div className="flex gap-1.5">
                                                                <input
                                                                    type="text"
                                                                    inputMode="numeric"
                                                                    maxLength={6}
                                                                    value={macOnuIhracPanel.dakika}
                                                                    onChange={(e) =>
                                                                        setMacOnuIhracPanel({
                                                                            ...macOnuIhracPanel,
                                                                            dakika: turkceBuyukHarf(e.target.value).replace(/[^0-9+DAMS]/g, '')
                                                                        })
                                                                    }
                                                                    placeholder="Örn: 65, 90+2"
                                                                    className="flex-1 min-w-0 bg-white border-2 border-slate-300 focus:border-red-500 rounded-xl px-2.5 py-2.5 text-sm font-black text-slate-900 text-center outline-none"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, dakika: 'DA' })}
                                                                    className={`px-2.5 rounded-xl text-[10px] font-black border-2 shrink-0 ${
                                                                        macOnuIhracPanel.dakika === 'DA'
                                                                            ? 'bg-amber-500 text-slate-950 border-amber-600'
                                                                            : 'bg-white text-slate-700 border-slate-300'
                                                                    }`}
                                                                    title="Devre Arası"
                                                                >
                                                                    DA
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setMacOnuIhracPanel({ ...macOnuIhracPanel, dakika: 'MS' })}
                                                                    className={`px-2.5 rounded-xl text-[10px] font-black border-2 shrink-0 ${
                                                                        macOnuIhracPanel.dakika === 'MS'
                                                                            ? 'bg-red-600 text-white border-red-700'
                                                                            : 'bg-white text-slate-700 border-slate-300'
                                                                    }`}
                                                                    title="Maç Sonu"
                                                                >
                                                                    MS
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const secilenForma =
                                                                macOnuIhracPanel.kisiTuru === 'futbolcu'
                                                                    ? macOnuIhracPanel.forma.trim()
                                                                    : macOnuIhracPanel.gorev;
                                                            if (!secilenForma) {
                                                                alert('⚠️ Lütfen forma numarası giriniz.');
                                                                return;
                                                            }
                                                            const yeniKayit = {
                                                                id: macOnuIhracPanel.duzenlenenId ?? Date.now(),
                                                                takim: macOnuIhracPanel.takim,
                                                                forma: secilenForma,
                                                                dakika: macOnuIhracPanel.dakika.trim()
                                                            };
                                                            setMacOnuForm((prev) => ({
                                                                ...prev,
                                                                mac_onu_ihraclar:
                                                                    macOnuIhracPanel.duzenlenenId !== null
                                                                        ? prev.mac_onu_ihraclar.map((x) =>
                                                                              x.id === macOnuIhracPanel.duzenlenenId ? yeniKayit : x
                                                                          )
                                                                        : [...prev.mac_onu_ihraclar, yeniKayit]
                                                            }));
                                                            setMacOnuIhracPanel({
                                                                ...macOnuIhracPanel,
                                                                acik: false,
                                                                duzenlenenId: null,
                                                                forma: '',
                                                                dakika: ''
                                                            });
                                                        }}
                                                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs py-3 rounded-xl shadow uppercase tracking-wider"
                                                    >
                                                        {macOnuIhracPanel.duzenlenenId !== null ? '✅ İHRACI GÜNCELLE' : '✅ EKLE'}
                                                    </button>
                                                </div>
                                            )}

                                            {macOnuForm.mac_onu_ihraclar.length === 0 ? (
                                                !macOnuIhracPanel.acik && (
                                                    <p className="text-[11px] text-slate-400 font-bold text-center py-1">
                                                        İhraç varsa yukarıdan forma no / kulübe ve dakikasını ekleyip detayını aşağıdaki not alanına yazabilirsiniz.
                                                    </p>
                                                )
                                            ) : (
                                                <div className="flex flex-wrap gap-2 pt-1">
                                                    {macOnuForm.mac_onu_ihraclar.map((item) => {
                                                        const isKulube = KULUBE_IHRAC_GOREVLERI.includes(item.forma);
                                                        const dkMetni =
                                                            item.dakika === 'MS'
                                                                ? 'MS'
                                                                : item.dakika === 'DA'
                                                                ? 'DA'
                                                                : item.dakika
                                                                ? `DK: ${item.dakika}`
                                                                : '';
                                                        return (
                                                            <div
                                                                key={item.id}
                                                                onClick={() =>
                                                                    setMacOnuIhracPanel({
                                                                        acik: true,
                                                                        duzenlenenId: item.id,
                                                                        takim: item.takim,
                                                                        kisiTuru: isKulube ? 'gorevli' : 'futbolcu',
                                                                        forma: isKulube ? '' : item.forma,
                                                                        gorev: isKulube ? item.forma : 'TEKNİK SORUMLU',
                                                                        dakika: item.dakika || '',
                                                                        neden: 'direkt_kirmizi',
                                                                        sebep: '',
                                                                        sebep_ozel: '',
                                                                        tutum: 'sorunsuz',
                                                                        tutum_detay: ''
                                                                    })
                                                                }
                                                                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl px-3 py-2 cursor-pointer transition-colors"
                                                                title="Düzenlemek için dokunun"
                                                            >
                                                                <span
                                                                    className={`text-[10px] font-black px-2 py-0.5 rounded ${
                                                                        item.takim === 'ev'
                                                                            ? 'bg-slate-900 text-white'
                                                                            : 'bg-amber-400 text-slate-950'
                                                                    }`}
                                                                >
                                                                    {item.takim === 'ev' ? 'EV SAHİBİ' : 'MİSAFİR'}
                                                                </span>
                                                                <span className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded">
                                                                    {isKulube ? item.forma : `NO: ${item.forma}`}
                                                                </span>
                                                                {dkMetni && (
                                                                    <span className="bg-white border border-slate-300 text-slate-800 text-[11px] font-black px-2 py-0.5 rounded">
                                                                        ⏱️ {dkMetni}
                                                                    </span>
                                                                )}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setMacOnuForm((prev) => ({
                                                                            ...prev,
                                                                            mac_onu_ihraclar: prev.mac_onu_ihraclar.filter((x) => x.id !== item.id)
                                                                        }));
                                                                    }}
                                                                    className="text-red-600 hover:text-red-800 font-black text-xs ml-1 px-1"
                                                                    title="Sil"
                                                                >
                                                                    ✕
                                                                </button>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </Fragment>
                                    )}
                                </div>                            
                                                          
                                {/* 3. SAHA İÇİ NOTLARI (AJANDA) */}
                                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                                    <h3 className="font-black text-xs md:text-sm text-slate-800 uppercase tracking-widest border-b border-slate-100 pb-2 mb-3">SAHA İÇİ NOTLARI (AJANDA)</h3>
                                    <textarea
                                        value={macOnuForm.ozel_not}
                                        onChange={e => setMacOnuForm({...macOnuForm, ozel_not: e.target.value})}
                                        className="w-full bg-slate-100 border border-slate-300 text-slate-800 font-medium px-4 py-3 rounded-lg focus:border-blue-500 focus:outline-none min-h-[120px] text-sm shadow-inner"
                                        placeholder={isOnderAslan ? "Maç sırasındaki ekstra olay ve notlarınızı buraya yazın..." : "Maç sırasındaki notlarınızı (dakika, ihraç detayı, olaylar vb.) buraya yazın..."}
                                    ></textarea>
                                    <p className="text-[10px] text-slate-500 mt-2 font-bold leading-tight">Bu notlar, maç sonu raporu doldururken otomatik olarak karşınıza çıkacaktır.</p>
                                </div>
                                
                                <button type="submit" disabled={macOnuKaydediliyor} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black py-4 rounded-xl shadow-lg uppercase tracking-widest transition-colors mb-4 md:mb-0 flex items-center justify-center gap-2 shrink-0">
                                    {macOnuKaydediliyor ? '⚙️ KAYDEDİLİYOR...' : '💾 BİLGİLERİ HAFIZAYA AL'}
                                </button>
                            </form>
                        </div>
                    </div>
                )}
                {/* 🔥 MAÇ ÖNÜ ANALİZİ EKRANI (GERÇEK VERİTABANI BAĞLANTILI) 🔥 */}
                {analizAcikMac && (
                    <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in-up tff-no-print">
                        <div className="bg-slate-900 border-2 border-indigo-500 rounded-2xl w-full max-w-2xl overflow-hidden flex flex-col shadow-2xl relative">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-indigo-500 to-purple-600"></div>
                            
                            <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center shrink-0">
                                <div className="flex items-center gap-3">
                                    <span className="text-3xl">📊</span>
                                    <div>
                                        <h2 className="text-white font-black text-sm md:text-base tracking-widest uppercase">MAÇ ÖNÜ ANALİZİ</h2>
                                        <p className="text-indigo-400 text-[10px] md:text-xs font-bold uppercase">{analizAcikMac.kategori_adi}</p>
                                    </div>
                                </div>
                                <button onClick={() => setAnalizAcikMac(null)} className="text-slate-400 hover:text-white font-bold text-3xl leading-none transition-colors ml-2">✕</button>
                            </div>
                            
                            <div className="p-4 md:p-6 bg-slate-900 overflow-y-auto max-h-[80vh] custom-scrollbar">
                                
                                {analizYukleniyor ? (
                                    <div className="flex flex-col items-center justify-center py-10">
                                        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                                        <p className="text-indigo-400 font-bold animate-pulse tracking-widest text-xs">AJAN BOT VERİLERİ SORGULUYOR...</p>
                                    </div>
                                ) : canliPuanDurumu.length === 0 ? (
                                    <div className="text-center bg-slate-800 border border-slate-700 p-8 rounded-xl">
                                        <span className="text-5xl block mb-4 opacity-50">🤖</span>
                                        <h3 className="text-white font-black text-lg mb-2">VERİTABANINDA KAYIT BULUNAMADI</h3>
                                        <p className="text-slate-400 text-xs font-medium mb-6 leading-relaxed">Bu lige ait puan durumu henüz Supabase veritabanımıza çekilmemiş. Botu manuel tetikleyerek verileri anında TFF/SofaScore'dan çekebilirsiniz.</p>
                                        <button onClick={analizVerileriniTetikle} className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-6 py-3 rounded-lg shadow-lg tracking-widest flex items-center justify-center gap-2 mx-auto transition-transform hover:scale-105">
                                            <span className="text-lg">⚡</span> BOTU TETİKLE VE VERİLERİ ÇEK
                                        </button>
                                    </div>
                                ) : (
                                    <div className="animate-fade-in-down">
                                        {/* VERİTABANINDAN GELEN TAKIM KARŞILAŞTIRMASI */}
                                        {(() => {
                                            const evVeri = canliPuanDurumu.find(t => t.takim_adi === analizAcikMac.ev_sahibi) || { puan: '?', siralama: '?' };
                                            const misVeri = canliPuanDurumu.find(t => t.takim_adi === analizAcikMac.misafir_takim) || { puan: '?', siralama: '?' };
                                            const evSira = canliPuanDurumu.findIndex(t => t.takim_adi === analizAcikMac.ev_sahibi) + 1;
                                            const misSira = canliPuanDurumu.findIndex(t => t.takim_adi === analizAcikMac.misafir_takim) + 1;

                                            return (
                                                <div className="flex justify-between items-center bg-slate-800 p-4 rounded-xl border border-slate-700 mb-6 relative overflow-hidden shadow-inner">
                                                    <div className="absolute inset-0 bg-gradient-to-r from-blue-900/20 via-transparent to-red-900/20"></div>
                                                    <div className="text-center relative z-10 w-2/5">
                                                        <div className="text-2xl md:text-3xl mb-1">🛡️</div>
                                                        <h3 className="text-white font-black text-xs md:text-sm uppercase truncate">{analizAcikMac.ev_sahibi}</h3>
                                                        {evVeri.puan !== '?' && <div className="text-emerald-400 font-bold text-[9px] md:text-[10px] mt-1 bg-emerald-900/40 border border-emerald-800/50 inline-block px-2 py-0.5 rounded">LİG {evSira}. Sİ ({evVeri.puan} Puan)</div>}
                                                    </div>
                                                    
                                                    <div className="text-slate-500 font-black text-xl md:text-2xl italic w-1/5 text-center">VS</div>
                                                    
                                                    <div className="text-center relative z-10 w-2/5">
                                                        <div className="text-2xl md:text-3xl mb-1">⚔️</div>
                                                        <h3 className="text-white font-black text-xs md:text-sm uppercase truncate">{analizAcikMac.misafir_takim}</h3>
                                                        {misVeri.puan !== '?' && <div className="text-red-400 font-bold text-[9px] md:text-[10px] mt-1 bg-red-900/40 border border-red-800/50 inline-block px-2 py-0.5 rounded">LİG {misSira}. Sİ ({misVeri.puan} Puan)</div>}
                                                    </div>
                                                </div>
                                            );
                                        })()}

                                        
                                        {/* VERİTABANINDAN ÇEKİLEN PUAN DURUMU */}
                                        <div className="flex justify-between items-end mb-3 border-b border-slate-700 pb-2">
                                            <h4 className="text-emerald-400 font-black text-[10px] tracking-widest uppercase">LİG GÜNCEL PUAN DURUMU</h4>
                                            <button onClick={analizVerileriniTetikle} className="text-[9px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 px-2 py-1 rounded transition-colors flex items-center gap-1 border border-slate-600 active:scale-95"><span>🔄</span> YENİLE</button>
                                        </div>
                                        
                                        {/* 🔥 120Hz ADAPTİF SIVI KAYDIRMA MOTORU (DONANIM HIZLANDIRMALI) 🔥 */}
                                        <div className="w-full bg-slate-800 rounded-lg border border-slate-700 overflow-hidden shadow-lg transform-gpu">
                                            <div className="w-full overflow-x-auto overscroll-x-none scrollbar-hide [-webkit-overflow-scrolling:touch] will-change-scroll">
                                                <table className="w-full min-w-[480px] text-left text-[10px] md:text-xs text-slate-300">
                                                    <thead className="bg-slate-950 text-slate-400">
                                                        <tr>
                                                            <th className="p-2 w-8 text-center">#</th>
                                                            <th className="p-2">TAKIM</th>
                                                            <th className="p-2 text-center w-6">O</th>
                                                            <th className="p-2 text-center w-6">G</th>
                                                            <th className="p-2 text-center w-6">B</th>
                                                            <th className="p-2 text-center w-6">M</th>
                                                            <th className="p-2 text-center w-8">AV</th>
                                                            <th className="p-2 text-center w-8 font-black text-white">P</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {canliPuanDurumu.map((takim, index) => {
                                                            const evSahibiKok = analizAcikMac.ev_sahibi.split(' ')[0];
                                                            const misafirKok = analizAcikMac.misafir_takim.split(' ')[0];
                                                            
                                                            const isEvSahibi = takim.takim_adi.includes(evSahibiKok);
                                                            const isMisafir = takim.takim_adi.includes(misafirKok);
                                                            
                                                            const rowClass = isEvSahibi ? 'bg-blue-900/30' : (isMisafir ? 'bg-red-900/20' : '');
                                                            const textClass = (isEvSahibi || isMisafir) ? 'text-white font-bold' : 'text-slate-400';
                                                                                                            
                                                            return (
                                                                <tr key={index} className={`border-b border-slate-700 hover:bg-slate-700/50 transition-colors ${rowClass}`}>
                                                                    <td className={`p-2 text-center font-bold ${isEvSahibi ? 'text-blue-400' : (isMisafir ? 'text-red-400' : 'text-slate-500')}`}>{index + 1}</td>
                                                                    <td className={`p-2 uppercase max-w-[140px] truncate ${textClass}`}>{takim.takim_adi}</td>
                                                                    <td className="p-2 text-center">{takim.oynadi}</td>
                                                                    <td className="p-2 text-center">{takim.galibiyet}</td>
                                                                    <td className="p-2 text-center">{takim.beraberlik}</td>
                                                                    <td className="p-2 text-center">{takim.maglubiyet}</td>
                                                                    <td className={`p-2 text-center font-bold ${takim.averaj > 0 ? 'text-emerald-400' : (takim.averaj < 0 ? 'text-red-400' : 'text-slate-400')}`}>{takim.averaj > 0 ? `+${takim.averaj}` : takim.averaj}</td>
                                                                    <td className="p-2 text-center font-black text-white">{takim.puan}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>

                                        {/* YAPAY ZEKA TAVSİYESİ */}
                                        <div className="mt-6 bg-indigo-950/40 border border-indigo-500/30 p-4 rounded-xl flex items-start gap-3 shadow-inner">
                                            <span className="text-2xl animate-pulse">🤖</span>
                                            <div>
                                                <h4 className="text-indigo-300 font-black text-[10px] md:text-xs tracking-widest uppercase mb-1">Yapay Zeka Saha Analizi</h4>
                                                <p className="text-slate-300 text-[11px] md:text-xs leading-relaxed font-medium">
                                                    Veritabanı kayıtlarına göre iki takım arasında puan farkı bulunmaktadır. Gerginliği yüksek geçebilecek bu müsabakada teknik alan ihlallerine ve yedek kulübesi itirazlarına karşı dikkatli olunuz.
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            
                            <div className="bg-slate-950 p-3 border-t border-slate-800 text-center shrink-0">
                                <p className="text-[8px] md:text-[9px] text-slate-600 font-mono tracking-wider uppercase">SUPABASE VERİTABANI: puan_durumlari BAĞLANTISI AKTİF 🟢</p>
                            </div>
                        </div>
                    </div>
                )}
            </Fragment> ); 
            }