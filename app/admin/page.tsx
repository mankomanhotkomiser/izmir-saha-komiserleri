"use client"
import React, { useState, useEffect, Fragment } from 'react'
import { supabase } from '../../lib/supabase'
import * as XLSX from 'xlsx'

// 🔥 LOGOLAR 🔥
const AMATOR_MERKEZ_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original";
const GELISIM_SOL_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original";
const GELISIM_SAG_LOGO = "https://upload.wikimedia.org/wikipedia/tr/0/0a/TFF_logo.png?utm_source=tr.wikipedia.org&utm_campaign=index&utm_content=original"; 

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
    if (typeof obj === 'string') {
        try { obj = JSON.parse(obj); } catch(e) { return {}; }
    }
    if (typeof obj !== 'object' || obj === null) return {};
    return obj;
};

const getAnaKategori = (kategori: any) => {
    if (!kategori) return 'amator';
    // Tüm boşlukları yok edip birleşik kelime gibi arıyoruz
    const temizKat = turkceBuyukHarf(kategori).replace(/\s+/g, '');
    
    // TFF P.G.L her zaman Amatör/Geçiş kategorisindedir
    if (temizKat.includes('P.G.L') || temizKat.includes('PGL') || temizKat.includes('PROFESYONELLİĞEGEÇİŞ') || temizKat.includes('BÖLGESEL') || temizKat === 'BAL') return 'amator';

    // Önce Kadın ve Gelişim liglerini süz
    if (temizKat.includes('KADIN') || temizKat.includes('KIZ')) return 'kadin';
    if (temizKat.includes('GELİŞİM') || temizKat.includes('AKADEMİ') || temizKat.includes('ELİT') || temizKat.includes('PAF') || temizKat.includes('TFFU')) return 'gelisim';
    
    // Sonra Profesyonelleri süz (İçinde Amatör geçmiyorsa)
    if (!temizKat.includes('AMATÖR')) {
        if (temizKat.includes('SÜPERLİG') || 
            temizKat.includes('1.LİG') || 
            temizKat.includes('2.LİG') || 
            temizKat.includes('3.LİG') || 
            temizKat.includes('ZİRAAT') || 
            temizKat.includes('TÜRKİYEKUPASI') ||
            temizKat.includes('ZTK') || // Zonguldak-Trabzon-Kastamonu :)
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
    if (anaKat === 'gelisim') return 'gelisim';
    return 'amator'; 
}

const detayliRaporGosterilirMi = (kategori: any) => {
    const katStr = turkceBuyukHarf(kategori);
    
    // 1. Ziraat Kupası, Süper Lig, 1. Lig, 2. Lig, 3. Lig vb. Profesyoneller
    if (raporTurunuBelirle(kategori) === 'yok') return false; 
    
    // 2. BAL Ligi (Bölgesel Amatör)
    if (katStr.includes('BAL') || katStr.includes('BÖLGESEL')) return false;
    
    // 3. PGL (Profesyonelliğe Geçiş Ligi)
    if (katStr.includes('PGL') || katStr.includes('P.G.L') || katStr.includes('PROFESYONELLİĞE GEÇİŞ')) return false;
    
    // Geri kalan (Gelişim ve Yerel Amatör) ligler rapor göstermek zorundadır
    return true; 
};

// 🔥 DİNAMİK İL VE PLAKA ÇÖZÜCÜ (İZMİR VARSAYILAN, KOCAELİ / İSTANBUL VB. TAM UYUMLU) 🔥
const SEHIR_PLAKA_HARITASI: Record<string, { ilAdi: string; plaka: string }> = {
    izmir: { ilAdi: 'İZMİR', plaka: '35' },
    kocaeli: { ilAdi: 'KOCAELİ', plaka: '41' },
    istanbul: { ilAdi: 'İSTANBUL', plaka: '34' },
    ankara: { ilAdi: 'ANKARA', plaka: '06' },
    bursa: { ilAdi: 'BURSA', plaka: '16' },
    antalya: { ilAdi: 'ANTALYA', plaka: '07' },
    manisa: { ilAdi: 'MANİSA', plaka: '45' },
    aydin: { ilAdi: 'AYDIN', plaka: '09' },
    mugla: { ilAdi: 'MUĞLA', plaka: '48' },
    balikesir: { ilAdi: 'BALIKESİR', plaka: '10' },
    denizli: { ilAdi: 'DENİZLİ', plaka: '20' },
    sakarya: { ilAdi: 'SAKARYA', plaka: '54' },
    trabzon: { ilAdi: 'TRABZON', plaka: '61' },
    samsun: { ilAdi: 'SAMSUN', plaka: '55' },
    adana: { ilAdi: 'ADANA', plaka: '01' }
};

const asciiAnahtarYap = (metin: any): string => {
    return turkceBuyukHarf(metin || '')
        .replace(/İ/g, 'I')
        .replace(/Ğ/g, 'G')
        .replace(/Ü/g, 'U')
        .replace(/Ş/g, 'S')
        .replace(/Ö/g, 'O')
        .replace(/Ç/g, 'C')
        .trim();
};

const sehirBilgisiCoz = (sehirKodu?: any): { ilAdi: string; plaka: string } => {
    const k = asciiAnahtarYap(sehirKodu || 'izmir').toLowerCase().replace(/\s+/g, '');
    if (SEHIR_PLAKA_HARITASI[k]) return SEHIR_PLAKA_HARITASI[k];
    if (!k) return SEHIR_PLAKA_HARITASI.izmir;
    return { ilAdi: turkceBuyukHarf(sehirKodu).trim(), plaka: '35' };
};

const resmiLigSablonlariGetir = (sehirKodu: any = 'izmir'): string[] => {
    const { ilAdi } = sehirBilgisiCoz(sehirKodu);
    return [
        'SÜPER AMATÖR',
        '1. AMATÖR',
        '2. AMATÖR',
        'P.G.L',
        `${ilAdi} U19 LİGİ`,
        `${ilAdi} U18 LİGİ`,
        `${ilAdi} U17 LİGİ`,
        `${ilAdi} U16 LİGİ`,
        `${ilAdi} U15 LİGİ`,
        `${ilAdi} U14 LİGİ`,
        `${ilAdi} U13 LİGİ`,
        `${ilAdi} U12 LİGİ`,
        `${ilAdi} U11 LİGİ`,
        'PAF LİGİ',
        'TFF U19 GELİŞİM LİGİ',
        'TFF U17 GELİŞİM LİGİ',
        'TFF U16 GELİŞİM LİGİ',
        'TFF U15 GELİŞİM LİGİ',
        'TFF U14 GELİŞİM LİGİ',
        'TFF U13 GELİŞİM LİGİ',
        'TFF KADINLAR SÜPER LİGİ',
        'TFF KADINLAR 1. LİGİ',
        'TFF KADINLAR 2. LİGİ',
        'TFF KADINLAR 3. LİGİ',
        'TFF U17 KIZLAR GELİŞİM LİGİ',
        'TFF U15 KIZLAR GELİŞİM LİGİ',
        'TRENDYOL SÜPER LİG',
        'TRENDYOL 1. LİG',
        'NESİNE 2. LİG',
        'NESİNE 3. LİG',
        'ZİRAAT TÜRKİYE KUPASI'
    ];
};

interface LigGumrukSonucu {
    durum: 'tam_uyumlu' | 'otomatik_duzeltildi' | 'belirsiz_yas' | 'tanimsiz' | 'manuel_onaylandi';
    hamDeger: string;
    kategori: string;
    secenekYerel?: string;
    secenekGelisim?: string;
    playOff: boolean;
    aciklama: string;
}

// 🔥 3 KATMANLI AKILLI EXCEL GÜMRÜK VE LİG NEVİSİ MOTORU 🔥
const akilliLigGumrukMotoru = (hamGirdi: any, sehirKodu: any = 'izmir'): LigGumrukSonucu => {
    const { ilAdi } = sehirBilgisiCoz(sehirKodu);
    const ham = turkceBuyukHarf(hamGirdi || '').trim().replace(/\s+/g, ' ');

    if (!ham) {
        return {
            durum: 'tanimsiz',
            hamDeger: '(BOŞ)',
            kategori: '',
            playOff: false,
            aciklama: 'Lig nevisi sütunu boş bırakılmış! Lütfen listeden resmi şablonu seçiniz.'
        };
    }

    // Play-Off ibaresini tespit et ve koru
    const playOffRegex = /\bPLAY\s*-?\s*OFF\b/i;
    const playOffVar = playOffRegex.test(asciiAnahtarYap(ham));
    const playOffEk = playOffVar ? ' PLAY-OFF' : '';

    // Çekirdek lig analizi için Play-Off ibaresini geçici olarak ayır
    const cekirdekTr = ham.replace(/PLAY\s*-?\s*OFF/gi, '').trim().replace(/\s+/g, ' ');
    const cekirdekAscii = asciiAnahtarYap(cekirdekTr);
    const bitisikAscii = cekirdekAscii.replace(/[\s.\-_]/g, '');

    if (!cekirdekAscii) {
        return {
            durum: 'tanimsiz',
            hamDeger: ham,
            kategori: '',
            playOff: playOffVar,
            aciklama: `Sadece "${ham}" yazılmış, hangi ligin Play-Off müsabakası olduğu belli değil!`
        };
    }

    const sonucUret = (hedefAnaSablon: string): LigGumrukSonucu => {
        const tamHedef = `${hedefAnaSablon}${playOffEk}`;
        const birebirAyniMi = ham === tamHedef;
        return {
            durum: birebirAyniMi ? 'tam_uyumlu' : 'otomatik_duzeltildi',
            hamDeger: ham,
            kategori: tamHedef,
            playOff: playOffVar,
            aciklama: birebirAyniMi ? '' : `"${ham}" -> "${tamHedef}" olarak standartlaştırıldı.`
        };
    };

    // 1. BAL VE PGL BİRLEŞTİRMESİ (Ne yazarsa yazsın TFF P.G.L olur)
    if (
        cekirdekAscii === 'BAL' ||
        bitisikAscii === 'BAL' ||
        bitisikAscii.startsWith('BALLIGI') ||
        bitisikAscii.includes('BOLGESELAMATOR') ||
        bitisikAscii.includes('BOLGESELLIG') ||
        bitisikAscii === 'PGL' ||
        bitisikAscii === 'TFFPGL' ||
        bitisikAscii.startsWith('PGLLIGI') ||
        bitisikAscii.includes('PROFESYONELLIGEGECIS')
    ) {
        return sonucUret('TFF P.G.L');
    }

    // 2. PAF LİGİ
    if (bitisikAscii === 'PAF' || bitisikAscii === 'PAFLIGI' || cekirdekAscii.startsWith('PAF ')) {
        return sonucUret('PAF LİGİ');
    }

    // 3. TFF KIZLAR VE KADINLAR LİGLERİ
    if (bitisikAscii.includes('KIZ')) {
        const kizYasMatch = cekirdekAscii.match(/(?:[UO0]\s*-?\s*)?(1[3-9])/);
        const kizYas = kizYasMatch ? kizYasMatch[1] : '15';
        return sonucUret(`TFF U${kizYas} KIZLAR GELİŞİM LİGİ`);
    }
    if (bitisikAscii.includes('KADIN')) {
        if (bitisikAscii.includes('SUPER')) return sonucUret('TFF KADINLAR SÜPER LİGİ');
        if (bitisikAscii.includes('1') || bitisikAscii.includes('BIRINCI')) return sonucUret('TFF KADINLAR 1. LİGİ');
        if (bitisikAscii.includes('2') || bitisikAscii.includes('IKINCI')) return sonucUret('TFF KADINLAR 2. LİGİ');
        if (bitisikAscii.includes('3') || bitisikAscii.includes('UCUNCU')) return sonucUret('TFF KADINLAR 3. LİGİ');
        return {
            durum: 'tanimsiz',
            hamDeger: ham,
            kategori: '',
            playOff: playOffVar,
            aciklama: `"${ham}" için Kadınlar lig kademesi (Süper / 1. / 2. / 3. Lig) belirtilmemiş.`
        };
    }

    // 4. BÜYÜKLER YEREL AMATÖR (Şehrine göre: İZMİR SÜPER AMATÖR, KOCAELİ SÜPER AMATÖR vb.)
    let buyukAmatorIl = ilAdi;
    Object.values(SEHIR_PLAKA_HARITASI).forEach((s) => {
        if (cekirdekAscii.includes(asciiAnahtarYap(s.ilAdi))) {
            buyukAmatorIl = s.ilAdi;
        }
    });
    if (
        bitisikAscii === 'SAL' ||
        bitisikAscii.includes('SUPERAMATOR') ||
        cekirdekAscii === 'S.AMATOR' ||
        cekirdekAscii === 'S. AMATOR'
    ) {
        return sonucUret(`${buyukAmatorIl} SÜPER AMATÖR`);
    }
    if (
        bitisikAscii === '1AK' ||
        bitisikAscii.includes('1AMATOR') ||
        bitisikAscii.includes('BIRINCIAMATOR')
    ) {
        return sonucUret(`${buyukAmatorIl} 1. AMATÖR`);
    }
    if (
        bitisikAscii === '2AK' ||
        bitisikAscii.includes('2AMATOR') ||
        bitisikAscii.includes('IKINCIAMATOR')
    ) {
        return sonucUret(`${buyukAmatorIl} 2. AMATÖR`);
    }

    // 5. ALTYAPI YAŞ GRUPLARI (U11 - U19, O14, 014, 14 YAŞ VB.)
    const yasEslesme =
        cekirdekAscii.match(/(?:^|\s)[UO0]\s*-?\s*(1[1-9])(?:\b|\s|L|$)/) ||
        cekirdekAscii.match(/\b(1[1-9])\s*YAS\b/);

    if (yasEslesme) {
        const yas = yasEslesme[1];
        const gelisimBelirtisiVar =
            bitisikAscii.includes('GELISIM') ||
            bitisikAscii.includes('GELSIM') ||
            bitisikAscii.includes('AKADEMI') ||
            bitisikAscii.includes('ELIT') ||
            cekirdekAscii.startsWith('TFF') ||
            bitisikAscii.includes('TFFU');

        let tespitEdilenIl = '';
        Object.values(SEHIR_PLAKA_HARITASI).forEach((s) => {
            if (cekirdekAscii.includes(asciiAnahtarYap(s.ilAdi))) {
                tespitEdilenIl = s.ilAdi;
            }
        });
        const yerelBelirtisiVar = Boolean(tespitEdilenIl) || bitisikAscii.includes('YEREL') || bitisikAscii.includes('AMATOR');

        // 5A. Açıkça TFF / Gelişim / Akademi / Elit yazılmışsa
        if (gelisimBelirtisiVar && !yerelBelirtisiVar) {
            if (yas === '11' || yas === '12') {
                return sonucUret(`${ilAdi} U${yas} LİGİ`);
            }
            return sonucUret(`TFF U${yas} GELİŞİM LİGİ`);
        }

        // 5B. Açıkça İl adı veya Yerel yazılmışsa
        if (yerelBelirtisiVar && !gelisimBelirtisiVar) {
            const kullanilacakIl = tespitEdilenIl || ilAdi;
            return sonucUret(`${kullanilacakIl} U${yas} LİGİ`);
        }

        // 5C. U11 ve U12'de TFF Gelişim olmadığı için sormadan direkt [İL] U11/U12 LİGİ yap
        if (yas === '11' || yas === '12') {
            return sonucUret(`${ilAdi} U${yas} LİGİ`);
        }

        // 5D. SARI ALARM: Başında İl veya TFF olmayan düz U13 - U19 yazımları
        const secenekYerel = `${ilAdi} U${yas} LİGİ${playOffEk}`;
        const secenekGelisim = `TFF U${yas} GELİŞİM LİGİ${playOffEk}`;
        return {
            durum: 'belirsiz_yas',
            hamDeger: ham,
            kategori: '',
            secenekYerel,
            secenekGelisim,
            playOff: playOffVar,
            aciklama: `Excel'de sadece "${ham}" yazıyor! Bu müsabaka "${secenekYerel}" mi yoksa "${secenekGelisim}" mi?`
        };
    }

    // 6. PROFESYONEL LİGLER VE TÜRKİYE KUPASI
    if (!bitisikAscii.includes('AMATOR')) {
        if (bitisikAscii === 'ZTK' || bitisikAscii.includes('ZIRAAT') || bitisikAscii.includes('TURKIYEKUPASI')) {
            return sonucUret('ZİRAAT TÜRKİYE KUPASI');
        }
        if (bitisikAscii.includes('SUPERLIG') || bitisikAscii === 'TRENDYOLSUPER' || bitisikAscii === 'TFFSUPERLIG') {
            return sonucUret('TRENDYOL SÜPER LİG');
        }
        if (bitisikAscii === '1LIG' || bitisikAscii.includes('TRENDYOL1') || bitisikAscii === 'TFF1LIG') {
            return sonucUret('TRENDYOL 1. LİG');
        }
        if (bitisikAscii === '2LIG' || bitisikAscii.includes('NESINE2') || bitisikAscii === 'TFF2LIG') {
            return sonucUret('NESİNE 2. LİG');
        }
        if (bitisikAscii === '3LIG' || bitisikAscii.includes('NESINE3') || bitisikAscii === 'TFF3LIG') {
            return sonucUret('NESİNE 3. LİG');
        }
    }

    // 7. KIRMIZI ALARM: Hiçbir resmi şablona uymayan yabancı/eksik metin
    return {
        durum: 'tanimsiz',
        hamDeger: ham,
        kategori: '',
        playOff: playOffVar,
        aciklama: `"${ham}" sistemdeki hiçbir resmi lig şablonuyla eşleşmedi! Lütfen listeden doğrusunu seçiniz.`
    };
};

// 🔥 HAKEM VE GÖZLEMCİ GÖSTERİM KONTROL MERKEZİ (P.G.L VE U18 TAM UYUMLU) 🔥
const getHakemGosterimModu = (kategori: any) => {
    if (!kategori) return 'uc_ve_gozlemci'; 
    const kat = turkceBuyukHarf(kategori);
    
    const isGelisim = kat.includes('GELİŞİM') || kat.includes('AKADEMİ') || kat.includes('ELİT') || kat.includes('TFF U');
    const isKizlar = kat.includes('KIZLAR') || kat.includes('KIZ');
    const isKadinlar = kat.includes('KADIN') && !isKizlar;
    const isPGLveyaBAL = kat.includes('PGL') || kat.includes('P.G.L') || kat.includes('PROFESYONELLİĞE GEÇİŞ') || kat.includes('BAL') || kat.includes('BÖLGESEL');
    
    if (isPGLveyaBAL || kat.includes('PAF')) return 'dort_ve_gozlemci';
    if (isKadinlar) {
        if (kat.includes('SÜPER')) return 'dort_ve_gozlemci';
        return 'uc_ve_gozlemci';
    }
    if (isKizlar) return 'uc_hakem';
    
    if (isGelisim) {
        if (kat.includes('U13') || kat.includes('U 13') || kat.includes('U-13')) return 'tek_hakem';
        
        if (kat.includes('U14') || kat.includes('U 14') || kat.includes('U-14') ||
            kat.includes('U15') || kat.includes('U 15') || kat.includes('U-15') ||
            kat.includes('U16') || kat.includes('U 16') || kat.includes('U-16')) return 'uc_hakem';
            
        if (kat.includes('U17') || kat.includes('U 17') || kat.includes('U-17') ||
            kat.includes('U18') || kat.includes('U 18') || kat.includes('U-18') ||
            kat.includes('U19') || kat.includes('U 19') || kat.includes('U-19')) return 'dort_ve_gozlemci';
    }
    
    // YEREL LİGLER KESİN KURALLARI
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
    
    if (kat.includes('U17') || kat.includes('U 17') || kat.includes('U-17') || kat.includes('17 YAŞ') ||
        kat.includes('U18') || kat.includes('U 18') || kat.includes('U-18') || kat.includes('18 YAŞ') ||
        kat.includes('U19') || kat.includes('U 19') || kat.includes('U-19') || kat.includes('19 YAŞ') ||
        kat.includes('1. AMATÖR') || kat.includes('1.AMATÖR') || kat.includes('BİRİNCİ AMATÖR') ||
        kat.includes('2. AMATÖR') || kat.includes('2.AMATÖR') || kat.includes('İKİNCİ AMATÖR') ||
        kat.includes('SÜPER AMATÖR')) {
        return 'uc_ve_gozlemci'; 
    }
    
    return 'uc_ve_gozlemci';
};

const guvenliTarih = (tarihMetni: any) => {
    if (!tarihMetni) return "-";
    try {
        const str = String(tarihMetni).trim();
        if (str.includes('.')) return str;
        if (str.includes('-')) {
            const parts = str.split('-');
            if (parts.length === 3) {
                if (parts[0].length === 4) return `${parts[2]}.${parts[1]}.${parts[0]}`;
                return `${parts[0]}.${parts[1]}.${parts[2]}`;
            }
        }
        return str;
    } catch (e) { return "-"; }
}

const guvenliSaat = (saatMetni: any) => {
    if (!saatMetni) return "-";
    try { return String(saatMetni).substring(0, 5); } 
    catch (e) { return "-"; }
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
      const kat = kategoriAdi.toLocaleUpperCase('tr-TR').replace(/\s+/g, ''); 

      // ASLA BOŞLUKLU KELİME YAZMA (Çünkü üst satırda tüm boşlukları sildik)
      const yasakliKelimeler = ['PAF', 'KADIN', 'KIZ', 'GELİŞİM', 'GELISIM', 'GELŞİM', 'GELSIM', 'AKADEMİ', 'AKADEMI', 'ELİT', 'ELIT'];
      for (let i = 0; i < yasakliKelimeler.length; i++) {
          if (kat.includes(yasakliKelimeler[i])) return false;
      }

      if (kat.includes('SÜPERLİG') || kat.includes('1.LİG') || kat.includes('2.LİG') || kat.includes('3.LİG') || kat.includes('BAL') || kat.includes('BÖLGESEL') || kat.includes('AMATÖR') || kat.includes('İZMİR') || kat.includes('KOCAELİ') || kat.includes('KUPA') || kat.includes('ZİRAAT') || kat.includes('PROFESYONEL') || kat.includes('PGL') || kat.includes('P.G.L') || kat.includes('U1') || kat.includes('U2') || kat.includes('U-') || kat.includes('TRENDYOL') || kat.includes('NESİNE') || kat.includes('ZTK') || kat.includes('TFFSÜPER')) {
          return true;
      }

      return false; 
  };
// 🔥 SABİT SEZON TAKVİMİ (16 EKİM 2026 CUMA = 1. HAFTA) 🔥
// Vercel UTC sorunu çözüldü, net ISO tarihi ile saat farkı sıfırlandı
const haftaNoHesapla = (zamanMs: number) => {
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
}
    if (!zamanMs) return 0;
    
    const d = new Date(zamanMs);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const gun = String(d.getDate()).padStart(2, '0');
    const islemTarihiStr = `${y}-${m}-${gun}`;
    
    // 16 Ekim 2026'dan önceyse 0. Hafta
    if (islemTarihiStr < "2026-10-16") return 0;
    
    // Tarihleri UTC formatında milisaniyeye çevirip tam gün farkı alıyoruz
    const msBaslangic = Date.parse("2026-10-16T00:00:00Z");
    const msIslem = Date.parse(`${islemTarihiStr}T00:00:00Z`);
    
    const farkGun = Math.floor((msIslem - msBaslangic) / (1000 * 60 * 60 * 24));
    return Math.floor(farkGun / 7) + 1;
};
const getZaman = (mac: any) => {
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
                if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
                else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            } else if (p.length === 2) {
                dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
            }
        }
        let saat = 0, dakika = 0;
        if (mac.saat) {
            const pSaat = String(mac.saat).split(':');
            saat = parseInt(pSaat[0] || '0', 10);
            dakika = parseInt(pSaat[1] || '0', 10);
        }
        const d = new Date(y, m, dNum, saat, dakika);
        return isNaN(d.getTime()) ? 0 : d.getTime();
    } catch (e) { return 0; }
};

const siralamaFiltresi = (a: any, b: any) => getZaman(a) - getZaman(b);

const getGunRengi = (tarihStr: string | null | undefined) => {
    if (!tarihStr) return 'text-slate-700';
    try {
        let dStr = tarihStr.trim();
        let y = 0, m = 0, dNum = 0;
        if (dStr.includes('.')) {
            const p = dStr.split('.');
            if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
        } else if (dStr.includes('-')) {
            const p = dStr.split('-');
            if (p.length === 3) {
                if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
                else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            } else if (p.length === 2) {
                dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
            }
        }
        if (!y) return 'text-slate-700';
        const d = new Date(y, m, dNum);
        const day = d.getDay(); 
        
        // 🔥 TFF ORİJİNAL EXCEL RENK PALETİ 🔥
        if (day === 0) return 'text-red-600 font-black';     // PAZAR: Kırmızı
        if (day === 1) return 'text-emerald-600 font-bold';  // PAZARTESİ: Yeşil
        if (day === 2) return 'text-cyan-600 font-bold';     // SALI: Turkuaz / Mavi
        if (day === 3) return 'text-orange-500 font-bold';   // ÇARŞAMBA: Turuncu
        if (day === 4) return 'text-purple-600 font-bold';   // PERŞEMBE: Mor
        if (day === 5) return 'text-pink-600 font-bold';     // CUMA: Pembe/Bordo
        if (day === 6) return 'text-black font-black';       // CUMARTESİ: Siyah
        
        return 'text-slate-700 font-bold'; 
    } catch (e) {
        return 'text-slate-700';
    }
};

const getGunIsmi = (tarihStr: string | null | undefined) => {
    if (!tarihStr) return '';
    try {
        let dStr = tarihStr.trim();
        let y = 0, m = 0, dNum = 0;
        if (dStr.includes('.')) {
            const p = dStr.split('.');
            if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
        } else if (dStr.includes('-')) {
            const p = dStr.split('-');
            if (p.length === 3) {
                if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
                else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
            } else if (p.length === 2) {
                dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
            }
        }
        if (!y) return '';
        const d = new Date(y, m, dNum);
        const gunler = ['PAZAR', 'PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ'];
        return gunler[d.getDay()];
    } catch (e) { return ''; }
};

const temizHakem = (isim: any) => {
    if (!isim) return '';
    const s = String(isim).trim().toLocaleUpperCase('tr-TR');
    if (s.includes('TIKLA VE')) return '';
    return String(isim).trim();
};

const formatMacKodu = (kod: any) => {
    if (!kod) return '-';
    const s = String(kod).trim();
    if (s.length === 1 && !isNaN(Number(s))) return `0${s}`;
    return s;
}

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

const EvetHayirBox = ({ val }: { val: any }) => (
    <div className="flex items-center gap-4 pointer-events-none">
        <div className="flex items-center gap-1">
            <span className="w-8 text-right text-slate-700">Evet</span>
            <div className="w-4 h-4 border border-black flex items-center justify-center text-xs font-bold bg-white text-black">{val === 'evet' ? 'X' : ''}</div>
        </div>
        <div className="flex items-center gap-1">
            <span className="w-8 text-right text-slate-700">Hayır</span>
            <div className="w-4 h-4 border border-black flex items-center justify-center text-xs font-bold bg-white text-black">{val === 'hayir' ? 'X' : ''}</div>
        </div>
    </div>
);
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

// ============================================================================
// 🪪 ADMİN VİZE YENİLEME (EK-2) VE ÖZLÜK EVRAKLARI KONTROL MERKEZİ
// ============================================================================
const adminEk2VizeYazdir = (kayit: any) => {
    const fv = kayit?.form_verileri || {};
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

    const sezonStr = kayit?.sezon || '2027-2028';
    const onayYili = sezonStr.split('-')[0] || '2027';
    const adSoyad = fv.ad_soyad || kayit?.ad_soyad || '';

    const doc = printWindow.document;
    doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=794, initial-scale=1">
<title>EK2_Vize_Formu_${esc(adSoyad)}</title>
<style>
  @page { size: A4 portrait; margin: 0mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0; padding: 0; width: 210mm; height: 297mm;
    background: #ffffff; color: #000000; font-family: Calibri, Arial, Helvetica, sans-serif;
  }
  .a4-dis-sayfa { width: 210mm; height: 295mm; padding: 9mm 11mm; background: #ffffff; overflow: hidden; }
  .a4-dis-cerceve {
    width: 100%; height: 100%; border: 1.6px solid #000000;
    padding: 9mm 13mm 10mm 13mm; display: flex; flex-direction: column; justify-content: space-between; background: #ffffff;
  }
  .ust-baslik { text-align: center; margin-bottom: 4mm; }
  .ust-baslik img { height: 60px; width: auto; display: block; margin: 0 auto 8px auto; }
  .ust-baslik h1 { margin: 0; font-family: "Times New Roman", Georgia, serif; font-size: 16px; font-weight: 800; letter-spacing: 0.03em; }
  .bilgi-ve-foto { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; margin-top: 2mm; }
  .bilgi-tablosu { flex: 1; border-collapse: collapse; font-size: 12.5px; font-weight: 700; }
  .bilgi-tablosu td { padding: 3.5px 2px; vertical-align: bottom; line-height: 1.3; }
  .bilgi-etiket { width: 175px; font-weight: 800; }
  .bilgi-iki-nokta { width: 12px; text-align: center; font-weight: 800; }
  .bilgi-deger { font-weight: 800; word-break: break-word; }
  .mail-satiri { color: #1d4ed8; text-decoration: underline; font-size: 12.5px; font-weight: 600; margin-top: 2px; display: inline-block; }
  .vesikalik-kutu { width: 35mm; height: 45mm; border: 1px solid #64748b; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; background: #f8fafc; }
  .vesikalik-kutu img { width: 100%; height: 100%; object-fit: cover; }
  .vesikalik-bos { font-size: 10px; font-weight: 700; color: #94a3b8; text-align: center; padding: 6px; }
  .beyan-blok { margin-top: 4mm; font-size: 12.2px; font-weight: 800; line-height: 1.55; }
  .beyan-paragraf { text-indent: 24px; margin: 0 0 10px 0; }
  .komiser-imza-satiri { display: flex; justify-content: flex-end; padding-right: 18mm; margin-top: 3mm; }
  .komiser-imza-kutu { text-align: center; min-width: 190px; font-size: 12px; font-weight: 800; line-height: 1.35; }
  .islak-imza-bosluk { height: 18mm; }
  .uygundur-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; text-align: center; font-size: 12px; font-weight: 800; margin-top: 2mm; }
  .uygundur-imza-bosluk { height: 17mm; }
  .alt-onay-blok { margin-top: 4mm; font-size: 12.2px; font-weight: 800; line-height: 1.55; }
  .noktali-kimlik { text-indent: 24px; margin: 0; }
  .bolge-muduru-kutu { text-align: center; margin-top: 3mm; font-size: 12.2px; font-weight: 800; line-height: 1.45; }
  .bolge-imza-bosluk { height: 16mm; }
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
              <tr><td class="bilgi-etiket">ADI SOYADI</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(adSoyad)}</td></tr>
              <tr><td class="bilgi-etiket">TC NO</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.tc_no || '')}</td></tr>
              <tr><td class="bilgi-etiket">DOĞUM YERİ ve TARİHİ</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.dogum_yeri_tarihi || '')}</td></tr>
              <tr><td class="bilgi-etiket">SAHA KOMİSERİ GÖREVİNE<br/>BAŞLAMA TARİHİ</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.baslama_tarihi || '')}</td></tr>
              <tr><td class="bilgi-etiket">İŞ ADRESİ</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.is_adresi || '')}</td></tr>
              <tr><td colspan="3" style="height:8px;"></td></tr>
              <tr><td class="bilgi-etiket">TELEFON ve FAX</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.telefon_fax || '')}</td></tr>
              <tr><td class="bilgi-etiket">CEP TLF. Ve MAİL</td><td class="bilgi-iki-nokta">:</td><td class="bilgi-deger">${esc(fv.cep_tlf || '')}</td></tr>
            </table>
            ${fv.email ? `<span class="mail-satiri">${esc(fv.email)}</span>` : ''}
          </div>
          <div class="vesikalik-kutu">
            ${kayit?.vesikalik_url
                ? `<img src="${esc(kayit.vesikalik_url)}" crossorigin="anonymous" alt="Vesikalık" />`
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
            <span style="display:inline-block;text-indent:0;">ONAYINIZA ARZ EDERİM. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${esc(fv.basvuru_tarihi || '01.06.2027')}</span>
          </p>
        </div>
      </div>
      <div class="komiser-imza-satiri">
        <div class="komiser-imza-kutu">
          <div>SAHA KOMİSERİNİN</div>
          <div>ADI SOYADI-İMZASI</div>
          <div style="margin-top:2px;">${esc(adSoyad)}</div>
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
        <p class="noktali-kimlik">YUKARIDA KİMLİĞİ YAZILI .........................................................................................</p>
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
      setTimeout(function() { window.print(); window.close(); }, 600);
    };
  </script>
</body>
</html>`);
    doc.close();
};

const AdminVizeEvrakMerkeziModal = ({
    acik,
    onKapat,
    aktifAdmin,
    tumKomiserler
}: {
    acik: boolean;
    onKapat: () => void;
    aktifAdmin: any;
    tumKomiserler: any[];
}) => {
    const [kayitlar, setKayitlar] = useState<any[]>([]);
    const [yukleniyor, setYukleniyor] = useState(false);
    const [arama, setArama] = useState('');
    const [durumFiltre, setDurumFiltre] = useState<'tumu' | 'tamam' | 'eksik'>('tumu');
    const [seciliOnizleme, setSeciliOnizleme] = useState<any | null>(null);

    // 🔥 TÜM KOMİSERLERE AÇMA / KAPATMA ONAY MEKANİZMASI 🔥
    const [herkeseAcik, setHerkeseAcik] = useState(false);
    const [onayPenceresiTipi, setOnayPenceresiTipi] = useState<'ac' | 'kapat' | null>(null);
    const [ayarGuncelleniyor, setAyarGuncelleniyor] = useState(false);

    const verileriGetir = async () => {
        setYukleniyor(true);
        try {
            const kayitliAdminKodu = (typeof window !== 'undefined' ? localStorage.getItem('aktifAdminKodu') : '') || '';
            const kayitliSehir = (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || aktifAdmin?.sehir || 'izmir';
            const isVIP = kayitliAdminKodu === 'mankoman' || aktifAdmin?.admin_kodu === 'mankoman';

            const { data: ayarData } = await supabase
                .from('komiser_vize_evraklari')
                .select('form_verileri')
                .eq('komiser_id', '__VIZE_SISTEM_AYARI__')
                .maybeSingle();

            if (ayarData?.form_verileri) {
                setHerkeseAcik(Boolean(ayarData.form_verileri.tum_komiserlere_acik));
            } else {
                setHerkeseAcik(false);
            }

            let q = supabase.from('komiser_vize_evraklari').select('*').order('updated_at', { ascending: false });
            if (!isVIP) q = q.eq('sehir', kayitliSehir);
            const { data, error } = await q;
            if (!error && Array.isArray(data)) {
                setKayitlar(data.filter((r: any) => !String(r?.komiser_id || '').startsWith('__')));
            }
        } catch (e) {
            console.error(e);
        } finally {
            setYukleniyor(false);
        }
    };

    const vizeGenelErisimDegistir = async (yeniDurum: boolean) => {
        setAyarGuncelleniyor(true);
        try {
            const { error } = await supabase
                .from('komiser_vize_evraklari')
                .upsert(
                    {
                        komiser_id: '__VIZE_SISTEM_AYARI__',
                        ad_soyad: 'SİSTEM GENEL VİZE AYARI',
                        sehir: aktifAdmin?.sehir || 'izmir',
                        sezon: '2027-2028',
                        form_verileri: {
                            tum_komiserlere_acik: yeniDurum,
                            guncelleyen_admin: aktifAdmin?.admin_kodu || 'admin',
                            guncelleme_zamani: new Date().toISOString()
                        },
                        updated_at: new Date().toISOString()
                    },
                    { onConflict: 'komiser_id' }
                );

            if (error) {
                alert('❌ Ayar güncellenirken hata oluştu: ' + error.message);
            } else {
                setHerkeseAcik(yeniDurum);
                setOnayPenceresiTipi(null);
            }
        } catch (err: any) {
            alert('Bağlantı hatası: ' + err?.message);
        } finally {
            setAyarGuncelleniyor(false);
        }
    };

    useEffect(() => {
        if (acik) verileriGetir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [acik]);

    if (!acik) return null;

    const pilotSiciller = ['35262701', '35262702', '35262735'];
    const pilotAdlar = ['SERVET KAYA', 'SELCUK SEZER', 'ONDER ASLAN'];

    const birlesikListe: any[] = [...kayitlar];
    (tumKomiserler || []).forEach((k: any) => {
        const temizSicil = String(k?.komiser_id || '').replace(/\s+/g, '');
        if (!temizSicil) return;
        const temizAd = asciiAnahtarYap(k?.ad_soyad || '');
        const pilotMu = pilotSiciller.includes(temizSicil) || pilotAdlar.includes(temizAd);

        // Sistem herkese açıksa tüm şube komiserlerini listele; kapalıysa sadece 3 pilotu (ve varsa kayıt gönderenleri) listele
        if (!herkeseAcik && !pilotMu) return;

        const zatenVar = birlesikListe.some(
            (x) => String(x?.komiser_id || '').replace(/\s+/g, '') === temizSicil
        );
        if (!zatenVar) {
            birlesikListe.push({
                komiser_id: k.komiser_id,
                ad_soyad: k.ad_soyad,
                sehir: k.sehir || 'izmir',
                sezon: '2027-2028',
                form_verileri: null,
                vesikalik_url: null,
                adli_sicil_url: null,
                saglik_raporu_url: null,
                updated_at: null
            });
        }
    });

    const evrakiTamMi = (item: any) =>
        Boolean(item?.form_verileri?.tc_no && item?.vesikalik_url && item?.adli_sicil_url && item?.saglik_raporu_url);

    birlesikListe.sort((a, b) => {
        const aYukledi = Boolean(a?.updated_at) ? 1 : 0;
        const bYukledi = Boolean(b?.updated_at) ? 1 : 0;
        if (aYukledi !== bYukledi) return bYukledi - aYukledi;
        return String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR');
    });

    const tamSayisi = birlesikListe.filter(evrakiTamMi).length;
    const eksikSayisi = birlesikListe.length - tamSayisi;

    const aranan = asciiAnahtarYap(arama);
    const suzulmus = birlesikListe.filter((item) => {
        if (durumFiltre === 'tamam' && !evrakiTamMi(item)) return false;
        if (durumFiltre === 'eksik' && evrakiTamMi(item)) return false;
        if (!aranan) return true;
        return (
            asciiAnahtarYap(item.ad_soyad || '').includes(aranan) ||
            String(item.komiser_id || '').replace(/\s+/g, '').includes(aranan)
        );
    });

    return (
        <div className="fixed inset-0 bg-black/85 z-[130] flex items-center justify-center p-3 md:p-5 backdrop-blur-sm tff-no-print">
            {/* 🔥 EMİN MİSİNİZ? ÖZEL ONAY PENCERESİ 🔥 */}
            {onayPenceresiTipi && (
                <div className="fixed inset-0 z-[180] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-slate-900 border-2 border-amber-400 rounded-2xl max-w-md w-full p-6 shadow-2xl text-center space-y-4">
                        <div className="text-5xl">{onayPenceresiTipi === 'ac' ? '⚠️' : '🔒'}</div>
                        <h3 className="text-lg md:text-xl font-black text-white tracking-wider uppercase">
                            EMİN MİSİNİZ?
                        </h3>
                        <p className="text-xs md:text-sm text-slate-200 font-bold leading-relaxed">
                            {onayPenceresiTipi === 'ac'
                                ? 'Şu andan itibaren "Evraklarım (2027-2028 Vize Yenileme)" bölümü tüm saha komiserlerine açılacaktır. Onaylıyor musunuz?'
                                : 'Şu andan itibaren "Evraklarım" bölümü genel görünümden kapatılıp yalnızca 3 pilot komisere (Servet Kaya, Selçuk Sezer, Önder Aslan) açık hale getirilecektir. Onaylıyor musunuz?'}
                        </p>
                        <div className="flex gap-3 pt-2">
                            <button
                                type="button"
                                disabled={ayarGuncelleniyor}
                                onClick={() => setOnayPenceresiTipi(null)}
                                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-black py-3.5 rounded-xl text-xs tracking-widest"
                            >
                                İPTAL
                            </button>
                            <button
                                type="button"
                                disabled={ayarGuncelleniyor}
                                onClick={() => vizeGenelErisimDegistir(onayPenceresiTipi === 'ac')}
                                className={`flex-1 text-white font-black py-3.5 rounded-xl text-xs tracking-widest shadow-lg ${
                                    onayPenceresiTipi === 'ac'
                                        ? 'bg-emerald-600 hover:bg-emerald-500 border border-emerald-400'
                                        : 'bg-amber-600 hover:bg-amber-500 border border-amber-400'
                                }`}
                            >
                                {ayarGuncelleniyor ? '⚙️ İŞLENİYOR...' : '✅ ONAYLA'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="bg-slate-900 border-2 border-cyan-500 rounded-2xl w-full max-w-6xl max-h-[94vh] overflow-hidden flex flex-col shadow-2xl">
                <div className="bg-cyan-950/60 p-4 border-b border-cyan-500/40 flex flex-wrap justify-between items-center gap-3 shrink-0">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm md:text-xl font-black text-cyan-300 tracking-widest uppercase flex items-center gap-2">
                                <span>🪪</span> 2027-2028 KOMİSER VİZE (EK-2) VE EVRAK MERKEZİ
                            </h2>
                            <span
                                className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                                    herkeseAcik
                                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500'
                                        : 'bg-amber-950 text-amber-300 border-amber-500'
                                }`}
                            >
                                {herkeseAcik ? '🟢 TÜM KOMİSERLERE AÇIK' : '🔒 SADECE 3 PİLOT KOMİSERE AÇIK'}
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-300 font-bold mt-1">
                            {herkeseAcik
                                ? `Tüm Şube Saha Komiserleri Aktif • Evrakı Tam Olan: ${tamSayisi} / ${birlesikListe.length}`
                                : 'Pilot Yetkililer: Servet Kaya (35262701) • Selçuk Sezer (35262702) • Önder Aslan (35262735)'}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {herkeseAcik ? (
                            <button
                                type="button"
                                onClick={() => setOnayPenceresiTipi('kapat')}
                                className="bg-amber-600 hover:bg-amber-500 text-white border border-amber-400 px-3.5 py-2 rounded-xl text-xs font-black tracking-wider shadow"
                            >
                                🔒 SADECE PİLOTLARA KAPAT
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setOnayPenceresiTipi('ac')}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400 px-3.5 py-2 rounded-xl text-xs font-black tracking-wider shadow animate-pulse"
                            >
                                🔓 TÜM KOMİSERLERE AÇ
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={verileriGetir}
                            className="bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-600 px-3 py-2 rounded-xl text-xs font-black"
                        >
                            🔄 YENİLE
                        </button>
                        <button
                            type="button"
                            onClick={onKapat}
                            className="text-slate-400 hover:text-white font-bold text-3xl leading-none px-2"
                        >
                            ✕
                        </button>
                    </div>
                </div>

                <div className="p-4 bg-slate-950 border-b border-slate-800 flex flex-col md:flex-row gap-3 justify-between items-center shrink-0">
                    <input
                        type="text"
                        value={arama}
                        onChange={(e) => setArama(e.target.value)}
                        placeholder="Komiser adı veya sicil numarası ile filtrele..."
                        className="w-full md:max-w-sm bg-slate-900 border border-slate-700 focus:border-cyan-500 rounded-xl px-4 py-2.5 text-xs font-bold text-white outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                        <button
                            type="button"
                            onClick={() => setDurumFiltre('tumu')}
                            className={`px-3 py-2 rounded-lg text-[11px] font-black border ${durumFiltre === 'tumu' ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-700'}`}
                        >
                            TÜMÜ ({birlesikListe.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setDurumFiltre('tamam')}
                            className={`px-3 py-2 rounded-lg text-[11px] font-black border ${durumFiltre === 'tamam' ? 'bg-emerald-600 text-white border-emerald-400' : 'bg-slate-900 text-emerald-400 border-slate-700'}`}
                        >
                            ✓ EVRAKI TAM ({tamSayisi})
                        </button>
                        <button
                            type="button"
                            onClick={() => setDurumFiltre('eksik')}
                            className={`px-3 py-2 rounded-lg text-[11px] font-black border ${durumFiltre === 'eksik' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-amber-400 border-slate-700'}`}
                        >
                            ⏳ EKSİK / BEKLEYEN ({eksikSayisi})
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3 custom-scrollbar bg-[#0b1120]">
                    {yukleniyor ? (
                        <div className="text-center py-12 text-cyan-400 font-black tracking-widest animate-pulse">
                            EVRAK DOSYALARI ÇEKİLİYOR...
                        </div>
                    ) : suzulmus.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 font-bold">
                            Henüz yüklenmiş vize evrak kaydı bulunamadı.
                        </div>
                    ) : (
                        suzulmus.map((item, idx) => {
                            const formHazir = Boolean(item.form_verileri && item.form_verileri.tc_no);
                            return (
                                <div
                                    key={`${item.komiser_id}-${idx}`}
                                    className="bg-slate-900 border border-slate-700 hover:border-cyan-500/60 rounded-2xl p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 transition-colors"
                                >
                                    <div className="flex items-center gap-4 min-w-0">
                                        <div className="w-14 h-16 rounded-xl bg-slate-950 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                                            {item.vesikalik_url ? (
                                                <img src={item.vesikalik_url} alt="Foto" className="w-full h-full object-cover" />
                                            ) : (
                                                <span className="text-xl opacity-40">👤</span>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-black text-white text-sm md:text-base uppercase">
                                                    {turkceBuyukHarf(item.ad_soyad)}
                                                </span>
                                                <span className="bg-slate-800 text-cyan-300 border border-slate-700 text-[10px] font-mono font-black px-2 py-0.5 rounded">
                                                    SİCİL: {item.komiser_id}
                                                </span>
                                                <span className="bg-amber-950/60 text-amber-300 border border-amber-700/50 text-[10px] font-black px-2 py-0.5 rounded">
                                                    {item.sezon || '2027-2028'}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-2 mt-2">
                                                <span className={`text-[10px] font-black px-2.5 py-1 rounded-md border ${formHazir ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}>
                                                    {formHazir ? '✓ EK-2 FORMU DOLU' : '⏳ EK-2 FORMU BEKLİYOR'}
                                                </span>
                                                <span className={`text-[10px] font-black px-2.5 py-1 rounded-md border ${item.vesikalik_url ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}>
                                                    {item.vesikalik_url ? '✓ VESİKALIK VAR' : '⏳ FOTOĞRAF YOK'}
                                                </span>
                                                <span className={`text-[10px] font-black px-2.5 py-1 rounded-md border ${item.adli_sicil_url ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}>
                                                    {item.adli_sicil_url ? '✓ ADLİ SİCİL YÜKLÜ' : '⏳ ADLİ SİCİL YOK'}
                                                </span>
                                                <span className={`text-[10px] font-black px-2.5 py-1 rounded-md border ${item.saglik_raporu_url ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}>
                                                    {item.saglik_raporu_url ? '✓ SAĞLIK RAPORU YÜKLÜ' : '⏳ SAĞLIK RAPORU YOK'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end shrink-0">
                                        {formHazir && (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => setSeciliOnizleme(item)}
                                                    className="bg-cyan-700 hover:bg-cyan-600 text-white text-[11px] font-black px-3.5 py-2.5 rounded-xl shadow border border-cyan-500"
                                                >
                                                    📄 EK-2 GÖR
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => adminEk2VizeYazdir(item)}
                                                    className="bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-black px-3.5 py-2.5 rounded-xl shadow border border-emerald-500"
                                                >
                                                    🖨️ EK-2 PDF
                                                </button>
                                            </>
                                        )}
                                        {item.adli_sicil_url && (
                                            <a
                                                href={item.adli_sicil_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600 text-[11px] font-black px-3 py-2.5 rounded-xl"
                                            >
                                                📥 ADLİ SİCİL
                                            </a>
                                        )}
                                        {item.saglik_raporu_url && (
                                            <a
                                                href={item.saglik_raporu_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="bg-slate-800 hover:bg-slate-700 text-pink-300 border border-slate-600 text-[11px] font-black px-3 py-2.5 rounded-xl"
                                            >
                                                🏥 SAĞLIK RAPORU
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* ADMİN TAM EKRAN EK-2 ÖNİZLEME PENCERESİ */}
            {seciliOnizleme && (() => {
                const fv = seciliOnizleme.form_verileri || {};
                const sezonStr = seciliOnizleme.sezon || '2027-2028';
                const onayYili = sezonStr.split('-')[0] || '2027';
                const adSoyad = fv.ad_soyad || seciliOnizleme.ad_soyad || '';
                return (
                    <div className="fixed inset-0 z-[150] bg-black/95 flex flex-col">
                        <div className="bg-slate-900 px-4 py-3.5 border-b border-slate-700 flex justify-between items-center shrink-0">
                            <h3 className="text-white font-black text-xs md:text-base tracking-widest uppercase truncate">
                                📄 EK-2 VİZE FORMU: {turkceBuyukHarf(adSoyad)} ({sezonStr})
                            </h3>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => adminEk2VizeYazdir(seciliOnizleme)}
                                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs px-4 py-2 rounded-xl shadow"
                                >
                                    🖨️ A4 PDF İNDİR / YAZDIR
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSeciliOnizleme(null)}
                                    className="bg-slate-800 hover:bg-slate-700 text-white font-black text-xs px-3.5 py-2 rounded-xl border border-slate-600"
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
                                            <div className="flex"><span className="w-44 shrink-0 font-extrabold">ADI SOYADI</span><span className="w-4">:</span><span className="font-extrabold">{adSoyad}</span></div>
                                            <div className="flex"><span className="w-44 shrink-0 font-extrabold">TC NO</span><span className="w-4">:</span><span className="font-extrabold">{fv.tc_no || '-'}</span></div>
                                            <div className="flex"><span className="w-44 shrink-0 font-extrabold">DOĞUM YERİ ve TARİHİ</span><span className="w-4">:</span><span className="font-extrabold">{fv.dogum_yeri_tarihi || '-'}</span></div>
                                            <div className="flex items-end"><span className="w-44 shrink-0 font-extrabold leading-tight">SAHA KOMİSERİ GÖREVİNE<br />BAŞLAMA TARİHİ</span><span className="w-4">:</span><span className="font-extrabold">{fv.baslama_tarihi || '-'}</span></div>
                                            <div className="flex"><span className="w-44 shrink-0 font-extrabold">İŞ ADRESİ</span><span className="w-4">:</span><span className="font-extrabold">{fv.is_adresi || '-'}</span></div>
                                            <div className="pt-2 flex"><span className="w-44 shrink-0 font-extrabold">TELEFON ve FAX</span><span className="w-4">:</span><span className="font-extrabold">{fv.telefon_fax || '-'}</span></div>
                                            <div className="flex"><span className="w-44 shrink-0 font-extrabold">CEP TLF. Ve MAİL</span><span className="w-4">:</span><span className="font-extrabold">{fv.cep_tlf || '-'}</span></div>
                                            {fv.email && <div className="text-blue-700 underline font-semibold">{fv.email}</div>}
                                        </div>
                                        <div className="w-[132px] h-[170px] border border-slate-500 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                                            {seciliOnizleme.vesikalik_url ? (
                                                <img src={seciliOnizleme.vesikalik_url} alt="Vesikalık" className="w-full h-full object-cover" />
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
                                            {sezonStr} FUTBOL SEZONUNDA BU GÖREVİME DEVAM ETMEK İSTİYORUM.<br />
                                            <span className="inline-block indent-0">ONAYINIZA ARZ EDERİM. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{fv.basvuru_tarihi || '01.06.2027'}</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex justify-end pr-14 my-4">
                                    <div className="text-center text-xs font-extrabold">
                                        <div>SAHA KOMİSERİNİN</div>
                                        <div>ADI SOYADI-İMZASI</div>
                                        <div className="mt-0.5">{adSoyad}</div>
                                        <div className="h-16"></div>
                                    </div>
                                </div>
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
                                <div className="text-[12.5px] font-extrabold leading-relaxed mt-4">
                                    <p className="indent-6">
                                        YUKARIDA KİMLİĞİ YAZILI .........................................................................................
                                    </p>
                                    <div>
                                        {sezonStr} FUTBOL SEZONUNDA FUTBOL SAHA KOMİSERLİĞİ GÖREVİNE DEVAM<br />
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
                    </div>
                );
            })()}
        </div>
    );
};

export default function AdminPage() {
  const [adminKodu, setAdminKodu] = useState('')
  const [vizeModalAcik, setVizeModalAcik] = useState(false)
  const [sifre, setSifre] = useState('')
  const [girisYapildi, setGirisYapildi] = useState(false)
  const [hata, setHatasi] = useState('')
  const [aktifAdmin, setAktifAdmin] = useState<any>(null) // Hangi adminin içeride olduğunu tutar
useEffect(() => {
    if (typeof window !== 'undefined') {
      const vize = localStorage.getItem('aktifAdminKodu');
      // 🔥 MANKOMAN VIP GEÇİŞ İZNİ EKLENDİ 🔥
      if (vize && (vize.startsWith('admin') || vize === 'mankoman')) {
        setGirisYapildi(true);
      } else {
        window.location.href = '/';
      }
    }
  }, []);
  // Otomatik Gizli Tünel Girişi (app/page.tsx'ten gelenler için)
  useEffect(() => {
      const otoGiris = async () => {
          const kayitliKod = localStorage.getItem('aktifAdminKodu');
          const kayitliSifre = localStorage.getItem('aktifAdminSifre');
          if (kayitliKod && kayitliSifre) {
              const { data } = await supabase.from('adminler').select('*').eq('admin_kodu', kayitliKod).single();
              if (data && data.sifre === kayitliSifre) {
                  setAktifAdmin(data);
                  setGirisYapildi(true);
              } else {
                  localStorage.removeItem('aktifAdminKodu');
                  localStorage.removeItem('aktifAdminSifre');
              }
          }
      };
      otoGiris();
  }, []);
  
  const [haftalikGruplar, setHaftalikGruplar] = useState<Record<number, any[]>>({})
  const [goruntulenenHafta, setGoruntulenenHafta] = useState<number | null>(null)
  const [sezonlukMaclar, setSezonlukMaclar] = useState<any[]>([]) 
  const [tumKomiserler, setTumKomiserler] = useState<any[]>([])
  const [tumMazeretler, setTumMazeretler] = useState<any[]>([])
  const [globalAktifHaftaNo, setGlobalAktifHaftaNo] = useState<number>(1)
  const [yukleniyor, setYukleniyor] = useState(true)
  const [sifreTalepleri, setSifreTalepleri] = useState<any[]>([])
  const [yeniSifreler, setYeniSifreler] = useState<Record<number, string>>({})
  const [talepIslemiYapiliyor, setTalepIslemiYapiliyor] = useState<number | null>(null)

  const [acikMacId, setAcikMacId] = useState<number | null>(null)
  const [tamEkranRaporMac, setTamEkranRaporMac] = useState<any>(null)

  const [kategoriKirmiziAcik, setKategoriKirmiziAcik] = useState(true)
  const [kategoriDisiplinAcik, setKategoriDisiplinAcik] = useState(true)
  const [kategoriOlaysizAcik, setKategoriOlaysizAcik] = useState(true)
  const [kategoriBekleyenAcik, setKategoriBekleyenAcik] = useState(true)
  const [kategoriIptalAcik, setKategoriIptalAcik] = useState(false)
  const [kategoriMazeretAcik, setKategoriMazeretAcik] = useState(false) 
  const [seciliAdminMazeretHafta, setSeciliAdminMazeretHafta] = useState<number | null>(null) 
  const [kategoriSicilAcik, setKategoriSicilAcik] = useState(false) 
  const [seciliSicilKomiserId, setSeciliSicilKomiserId] = useState<string>('') 

  const [excelModalAcik, setExcelModalAcik] = useState(false)
  const [yuklenenExcelVerisi, setYuklenenExcelVerisi] = useState<any[]>([])
  const [excelKaydediliyor, setExcelKaydediliyor] = useState(false)
  const [excelHata, setExcelHata] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false) 

  const [bultenModalAcik, setBultenModalAcik] = useState(false)
  const [bultenTab, setBultenTab] = useState<'gorev' | 'sonuc'>('gorev')

  const [finansVerileri, setFinansVerileri] = useState<any[]>([])
  const [finansModalAcik, setFinansModalAcik] = useState(false)
  const [seciliBordroAy, setSeciliBordroAy] = useState<string | null>(null)
  const [acikAdminBordroKomiser, setAcikAdminBordroKomiser] = useState<any | null>(null)

  const [atamaSelects, setAtamaSelects] = useState<Record<number, string>>({})
  const [degisimAcikMacId, setDegisimAcikMacId] = useState<number | null>(null)
  const [yeniKomiserId, setYeniKomiserId] = useState<string>('')

  const [susturulanAlarmlar, setSusturulanAlarmlar] = useState<number[]>([]);

  const [sistemYonetimModalAcik, setSistemYonetimModalAcik] = useState(false)
  const [sistemTab, setSistemTab] = useState<'komiser_ekle' | 'mac_ekle' | 'mac_sil' | 'nevi_duzelt' | 'statu_ekle' | 'talimat_ekle'>('komiser_ekle')

  // 🔥 KISTASLI TOPLU LİG NEVİSİ (KATEGORİ) DÜZELTME MOTORU 🔥
  const [neviKapsam, setNeviKapsam] = useState<'aktif_hafta' | 'tum_sezon'>('aktif_hafta')
  const [neviEslesmeTipi, setNeviEslesmeTipi] = useState<'tam' | 'iceren'>('tam')
  const [eskiNeviKistas, setEskiNeviKistas] = useState('')
  const [yeniNeviDeger, setYeniNeviDeger] = useState('')
  const [neviTebellugSifirla, setNeviTebellugSifirla] = useState(false)
  const [neviGuncelleniyor, setNeviGuncelleniyor] = useState(false)

  // TFF ve Gelişim liglerine ASLA dokunmadan yazım hatalarını ve BAL -> P.G.L dönüşümünü standartlaştırır
  const yerelNeviStandartlastir = (hamKategori: any, sehirKodu: string = 'izmir'): string => {
      const analiz = akilliLigGumrukMotoru(hamKategori, sehirKodu);
      if (analiz.durum === 'tam_uyumlu' || analiz.durum === 'otomatik_duzeltildi') {
          return analiz.kategori;
      }
      if (analiz.durum === 'belirsiz_yas' && analiz.secenekYerel) {
          return analiz.secenekYerel;
      }
      return turkceBuyukHarf(hamKategori || '').trim().replace(/\s+/g, ' ');
  };

  const neviHavuzunuGetir = () => {
      if (neviKapsam === 'aktif_hafta' && goruntulenenHafta !== null) {
          return haftalikGruplar[goruntulenenHafta] || [];
      }
      return sezonlukMaclar || [];
  };

  const kistasEslesenMaclariBul = () => {
      const aranan = turkceBuyukHarf(eskiNeviKistas).trim();
      if (!aranan) return [];
      return neviHavuzunuGetir().filter((m: any) => {
          const mevcutKat = turkceBuyukHarf(m?.kategori_adi || '').trim();
          if (neviEslesmeTipi === 'tam') {
              return mevcutKat === aranan;
          }
          // "İçinde geçen" modunda bile kaza ile TFF liglerini vurmamak için koruma:
          if (!aranan.includes('TFF') && mevcutKat.includes('TFF')) return false;
          return mevcutKat.includes(aranan);
      });
  };

  const kistasliNeviGuncelleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const hedefYeniKat = turkceBuyukHarf(yeniNeviDeger).trim();
      if (!eskiNeviKistas.trim() || !hedefYeniKat) {
          alert("Lütfen hem düzeltilecek eski neviyi hem de yeni neviyi giriniz!");
          return;
      }
      const eslesenler = kistasEslesenMaclariBul();
      if (eslesenler.length === 0) {
          alert("Belirttiğiniz kıstasa uyan hiçbir maç bulunamadı!");
          return;
      }

      const tebellugluSayi = eslesenler.filter((m: any) => m.tebellug_edildi).length;
      const tebellugsuzSayi = eslesenler.length - tebellugluSayi;

      const onay = window.confirm(
          `📋 TOPLU LİG NEVİSİ GÜNCELLEME ONAYI\n\n` +
          `• Eski Kıstas: "${turkceBuyukHarf(eskiNeviKistas).trim()}"\n` +
          `• Yeni Lig Nevisi: "${hedefYeniKat}"\n` +
          `• Etkilenecek Maç: ${eslesenler.length} adet (${tebellugluSayi} tebellüğlü, ${tebellugsuzSayi} tebellüğsüz)\n` +
          `• Tebellüğ Durumu: ${neviTebellugSifirla ? 'Sıfırlanacak (Yeniden onay istenecek)' : 'KORUNACAK (Komiserlere alarm gitmez)'}\n\n` +
          `Onaylıyor musunuz?`
      );
      if (!onay) return;

      setNeviGuncelleniyor(true);
      try {
          const hedefIdler = eslesenler.map((m: any) => m.id);
          const guncelAlanlar: any = { kategori_adi: hedefYeniKat };
          if (neviTebellugSifirla) guncelAlanlar.tebellug_edildi = false;

          const parcaBoyutu = 200;
          for (let i = 0; i < hedefIdler.length; i += parcaBoyutu) {
              const parca = hedefIdler.slice(i, i + parcaBoyutu);
              const { error } = await supabase.from('musabakalar').update(guncelAlanlar).in('id', parca);
              if (error) throw error;
          }

          const idSet = new Set(hedefIdler);
          setSezonlukMaclar(prev => prev.map(m => idSet.has(m.id) ? { ...m, ...guncelAlanlar } : m));
          setHaftalikGruplar(prev => {
              const yeni: Record<number, any[]> = {};
              Object.keys(prev).forEach(h => {
                  yeni[Number(h)] = (prev[Number(h)] || []).map(m => idSet.has(m.id) ? { ...m, ...guncelAlanlar } : m);
              });
              return yeni;
          });

          alert(`✅ Başarılı! Toplam ${hedefIdler.length} maçın nevisi "${hedefYeniKat}" olarak güncellendi.`);
          setEskiNeviKistas('');
      } catch (err: any) {
          alert("Hata: " + err.message);
      }
      setNeviGuncelleniyor(false);
  };

  // Tek tıkla tüm düz O14, O17, U14, U17, U19 vb. yerel ligleri bulup İZMİR U... LİGİ yapar
  const otomatikDuzYerelLigleriTamirEt = async () => {
      const sehirKodu = aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'izmir';
      const havuz = neviHavuzunuGetir();
      const tamirListesi: { id: number; eski: string; yeni: string }[] = [];

      havuz.forEach((m: any) => {
          const mevcut = turkceBuyukHarf(m?.kategori_adi || '').trim().replace(/\s+/g, ' ');
          const duzeltilmis = yerelNeviStandartlastir(mevcut, sehirKodu);
          if (mevcut && duzeltilmis && mevcut !== duzeltilmis) {
              tamirListesi.push({ id: m.id, eski: mevcut, yeni: duzeltilmis });
          }
      });

      if (tamirListesi.length === 0) {
          alert("✅ Harika! Seçili kapsamda düz yazılmış (O14, O17, U19 vb.) hatalı yerel lig kaydı bulunamadı.");
          return;
      }

      const ozetHarita = new Map<string, number>();
      tamirListesi.forEach(item => {
          const anahtar = `"${item.eski}" ➔ "${item.yeni}"`;
          ozetHarita.set(anahtar, (ozetHarita.get(anahtar) || 0) + 1);
      });
      const ozetMetni = Array.from(ozetHarita.entries()).map(([k, adet]) => `• ${k} (${adet} Maç)`).join('\n');

      const onay = window.confirm(
          `🤖 OTOMATİK YEREL LİG NEVİSİ TAMİRİ\n\n` +
          `TFF Gelişim liglerine hiç dokunulmadan aşağıdaki ${tamirListesi.length} maç düzeltilecektir (Tebellüğ durumları korunur):\n\n` +
          `${ozetMetni}\n\nOnaylıyor musunuz?`
      );
      if (!onay) return;

      setNeviGuncelleniyor(true);
      try {
          // Aynı yeni kategoriye gidecek ID'leri gruplayıp tek sorguda güncelle (Sıfır kota israfı!)
          const yeniyeGoreGrup = new Map<string, number[]>();
          tamirListesi.forEach(item => {
              if (!yeniyeGoreGrup.has(item.yeni)) yeniyeGoreGrup.set(item.yeni, []);
              yeniyeGoreGrup.get(item.yeni)!.push(item.id);
          });

          for (const [yeniKat, idler] of Array.from(yeniyeGoreGrup.entries())) {
              const parcaBoyutu = 200;
              for (let i = 0; i < idler.length; i += parcaBoyutu) {
                  const parca = idler.slice(i, i + parcaBoyutu);
                  const { error } = await supabase.from('musabakalar').update({ kategori_adi: yeniKat }).in('id', parca);
                  if (error) throw error;
              }
          }

          const degisimMap = new Map(tamirListesi.map(x => [x.id, x.yeni]));
          setSezonlukMaclar(prev => prev.map(m => degisimMap.has(m.id) ? { ...m, kategori_adi: degisimMap.get(m.id) } : m));
          setHaftalikGruplar(prev => {
              const yeni: Record<number, any[]> = {};
              Object.keys(prev).forEach(h => {
                  yeni[Number(h)] = (prev[Number(h)] || []).map(m => degisimMap.has(m.id) ? { ...m, kategori_adi: degisimMap.get(m.id) } : m);
              });
              return yeni;
          });

          alert(`✅ Tamamlandı! Toplam ${tamirListesi.length} maçın lig nevisi standart formata kavuşturuldu.`);
      } catch (err: any) {
          alert("Hata: " + err.message);
      }
      setNeviGuncelleniyor(false);
  };

  const [otomatikYenile, setOtomatikYenile] = useState(true) // 🔥 YENİ: RADAR KONTROLÜ 🔥
  
  const [tumStatuler, setTumStatuler] = useState<any[]>([])
  const [genelTalimat, setGenelTalimat] = useState('')
  const [talimatKaydediliyor, setTalimatKaydediliyor] = useState(false)
  
  const [statuForm, setStatuForm] = useState<any>({ 
      id: null, kategori_anahtar: '', baslik: '', yas_siniri: '', 
      sure: '', devre_arasi: '', top: '', degisiklik: '', beraberlik: '', hakem: '',
      oyuncu_sayisi: '', yedek_oyuncu_sayisi: '', degisiklik_uygulamasi: '', 
      saha_olcusu: '', en_az_oyuncu_sahaya_cikis: '', en_az_oyuncu_tatil: '', yabanci_oyuncu: '', gozlemci: ''
  })
  const [statuKaydediliyor, setStatuKaydediliyor] = useState(false)

  const [yeniPersonelAd, setYeniPersonelAd] = useState('')
  const [yeniPersonelSicil, setYeniPersonelSicil] = useState('')
  const [personelEkleniyor, setPersonelEkleniyor] = useState(false)

  const [yeniHakemAd, setYeniHakemAd] = useState('')
  const [hakemEkleniyor, setHakemEkleniyor] = useState(false)

  const [manuelMacKodu, setManuelMacKodu] = useState('')
  const [manuelMacTarih, setManuelMacTarih] = useState('')
  const [manuelMacSaat, setManuelMacSaat] = useState('')
  const [manuelMacSaha, setManuelMacSaha] = useState('')
  const [manuelMacLig, setManuelMacLig] = useState('')
  const [manuelMacEv, setManuelMacEv] = useState('')
  // 🔥 YENİ: MAÇ BİLGİSİ GÜNCELLEME (SAHA/SAAT) EKRANI STATELERİ VE FONKSİYONLARI 🔥
  const [manuelMacMis, setManuelMacMis] = useState('')
  const [manuelMacEkleniyor, setManuelMacEkleniyor] = useState(false)
  const [genelArama, setGenelArama] = useState('')
  const [bilgiGuncelleAcikMac, setBilgiGuncelleAcikMac] = useState<any | null>(null);
  const [guncelMacKodu, setGuncelMacKodu] = useState('');
  const [guncelKategori, setGuncelKategori] = useState('');
  const [guncelEvSahibi, setGuncelEvSahibi] = useState('');
  const [guncelMisafir, setGuncelMisafir] = useState('');
  const [guncelTarih, setGuncelTarih] = useState('');
  const [guncelSaat, setGuncelSaat] = useState('');
  const [guncelSaha, setGuncelSaha] = useState('');
  const [guncelKomiserId, setGuncelKomiserId] = useState('');
  const [bilgiGuncelleniyor, setBilgiGuncelleniyor] = useState(false);
  
  const acBilgiGuncellePenceresi = (mac: any) => {
      setBilgiGuncelleAcikMac(mac);
      let safeDate = '';
      if (mac.tarih) {
          const tStr = String(mac.tarih).trim();
          if (tStr.includes('.')) {
              const parts = tStr.split('.');
              if (parts.length === 3) safeDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          } else if (tStr.includes('/')) {
              const parts = tStr.split('/');
              if (parts.length === 3) safeDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          } else {
              safeDate = tStr;
          }
      }
      setGuncelMacKodu(mac.mac_kodu ? String(mac.mac_kodu) : '');
      setGuncelKategori(mac.kategori_adi || '');
      setGuncelEvSahibi(mac.ev_sahibi || '');
      setGuncelMisafir(mac.misafir_takim || '');
      setGuncelTarih(safeDate);
      setGuncelSaat(mac.saat ? String(mac.saat).substring(0, 5) : '');
      setGuncelSaha(mac.saha || '');
      setGuncelKomiserId(mac.komiser_id && mac.komiser_id !== 'null' ? String(mac.komiser_id) : '');
  };

  const takimlariYerDegistir = () => {
      const geciciEv = guncelEvSahibi;
      setGuncelEvSahibi(guncelMisafir);
      setGuncelMisafir(geciciEv);
  };

  const bilgileriGuncelleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!bilgiGuncelleAcikMac) return;
      setBilgiGuncelleniyor(true);
      try {
          const payload: any = {
              mac_kodu: String(guncelMacKodu || '').trim(),
              kategori_adi: turkceBuyukHarf(guncelKategori).trim(),
              ev_sahibi: turkceBuyukHarf(guncelEvSahibi).trim(),
              misafir_takim: turkceBuyukHarf(guncelMisafir).trim(),
              tarih: guncelTarih,
              saat: guncelSaat || null,
              saha: turkceBuyukHarf(guncelSaha).trim(),
              komiser_id: guncelKomiserId ? guncelKomiserId : null,
              tebellug_edildi: bilgiGuncelleAcikMac.skor_girildi ? true : false
          };
          
          const { error } = await supabase.from('musabakalar').update(payload).eq('id', bilgiGuncelleAcikMac.id);
          if (error) throw error;
          
          const guncelSezonListesi = sezonlukMaclar.map((m: any) => m.id === bilgiGuncelleAcikMac.id ? { ...m, ...payload } : m);
          setSezonlukMaclar(guncelSezonListesi);
          const yeniGruplar: Record<number, any[]> = {};
          guncelSezonListesi.forEach((mac: any) => {
              if (!mac.tarih) return;
              const hIndex = haftaNoHesapla(cumaBul(mac.tarih));
              if (hIndex >= 0) {
                  if (!yeniGruplar[hIndex]) yeniGruplar[hIndex] = [];
                  yeniGruplar[hIndex].push(mac);
              }
          });
          Object.keys(yeniGruplar).forEach((k: string) => yeniGruplar[Number(k)].sort(siralamaFiltresi));
          setHaftalikGruplar(yeniGruplar);

          alert("✅ Maç kartı tüm detaylarıyla güncellendi!\nKomiserin güncellenen kartı görebilmesi için görev onayı (tebellüğ) yenilendi.");
          setBilgiGuncelleAcikMac(null);
      } catch (err: any) {
          alert("Hata: " + err.message);
      }
      setBilgiGuncelleniyor(false);
  };

  const girisKontrol = (e: React.FormEvent) => {
    e.preventDefault()
    // ÖNDER KOMUTANIN ÖZEL ŞİFRESİ
    if (sifre === '20003535') { 
        setAktifAdmin({ admin_kodu: 'mankoman', sehir: 'izmir' });
        setGirisYapildi(true); 
        setHatasi(''); 
    } 
    else { setHatasi('Hatalı şifre. Yönetim Merkezine giriş reddedildi.') }
  }

  const cumaBul = (tarihMetni: any) => {
    if (!tarihMetni) return 0
    try {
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

  const sezonlukMaclarRef = React.useRef<any[]>([]);
  const goruntulenenHaftaRef = React.useRef<number | null>(null);
  const kategoriMazeretAcikRef = React.useRef<boolean>(false);
  const finansModalAcikRef = React.useRef<boolean>(false);
  const sistemYonetimModalAcikRef = React.useRef<boolean>(false);
  const finansYuklendiRef = React.useRef<boolean>(false);
  const sistemVerisiYuklendiRef = React.useRef<boolean>(false);
  const radarCalisiyorRef = React.useRef<boolean>(false);
  const sonRadarZamaniRef = React.useRef<number>(0);

  useEffect(() => { sezonlukMaclarRef.current = sezonlukMaclar; }, [sezonlukMaclar]);
  useEffect(() => { goruntulenenHaftaRef.current = goruntulenenHafta; }, [goruntulenenHafta]);
  useEffect(() => { kategoriMazeretAcikRef.current = kategoriMazeretAcik; }, [kategoriMazeretAcik]);
  useEffect(() => { finansModalAcikRef.current = finansModalAcik; }, [finansModalAcik]);
  useEffect(() => { sistemYonetimModalAcikRef.current = sistemYonetimModalAcik; }, [sistemYonetimModalAcik]);

  const gruplariGuncelle = (macListesi: any[]) => {
    const gruplar: Record<number, any[]> = {};
    macListesi.forEach((mac: any) => {
      if (!mac?.tarih) return;
      const hCuma = cumaBul(mac.tarih);
      const hIndex = haftaNoHesapla(hCuma);
      if (hIndex >= 0) {
        if (!gruplar[hIndex]) gruplar[hIndex] = [];
        gruplar[hIndex].push(mac);
      }
    });
    Object.keys(gruplar).forEach((k: string) => gruplar[Number(k)].sort(siralamaFiltresi));
    setHaftalikGruplar(gruplar);

    const enYakinHaftaNo = haftaNoHesapla(Date.now());
    setGlobalAktifHaftaNo(enYakinHaftaNo);
    if (goruntulenenHaftaRef.current === null) {
      setGoruntulenenHafta(enYakinHaftaNo);
    }
  };

  useEffect(() => { 
      if (girisYapildi) { 
          veriGetir();
          try {
              const kayitliAlarmlar = localStorage.getItem('karargahSusturulanAlarmlar');
              if (kayitliAlarmlar) setSusturulanAlarmlar(JSON.parse(kayitliAlarmlar));
          } catch(e) {}
      } 
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girisYapildi]);

  // 🔥 BORDRO FİNANS VERİLERİNİ SADECE BORDROLAR AÇILDIĞINDA 1 KEZ ÇEK 🔥
  useEffect(() => {
      if (!girisYapildi || !finansModalAcik || finansYuklendiRef.current) return;
      const finansGetir = async () => {
          try {
              const kayitliAdminKodu = localStorage.getItem('aktifAdminKodu') || '';
              const kayitliSehir = localStorage.getItem('aktifSehir') || aktifAdmin?.sehir || 'izmir';
              const isVIP = kayitliAdminKodu === 'mankoman' || aktifAdmin?.admin_kodu === 'mankoman';
              let finansQuery = supabase.from('komiser_finans').select('*');
              if (!isVIP) finansQuery = finansQuery.eq('sehir', kayitliSehir);
              const { data: fData, error: fError } = await finansQuery;
              if (!fError && fData) {
                  setFinansVerileri(fData || []);
                  finansYuklendiRef.current = true;
              }
          } catch (err) { console.error(err); }
      };
      finansGetir();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girisYapildi, finansModalAcik]);

  // 🔥 STATÜ VE TALİMATLARI SADECE SİSTEM YÖNETİMİ AÇILDIĞINDA 1 KEZ ÇEK 🔥
  useEffect(() => {
      if (!girisYapildi || !sistemYonetimModalAcik || sistemVerisiYuklendiRef.current) return;
      const sistemVerileriniGetir = async () => {
          try {
              const { data: statuData } = await supabase.from('lig_statuleri').select('*');
              if (statuData) setTumStatuler(statuData || []);
              const { data: talimatData } = await supabase.from('genel_talimatlar').select('*').limit(1).single();
              if (talimatData) setGenelTalimat(talimatData.metin || '');
              sistemVerisiYuklendiRef.current = true;
          } catch (err) { console.error(err); }
      };
      sistemVerileriniGetir();
  }, [girisYapildi, sistemYonetimModalAcik]);

  const alarmSustur = (id: number) => {
      const yeni = [...susturulanAlarmlar, id];
      setSusturulanAlarmlar(yeni);
      localStorage.setItem('karargahSusturulanAlarmlar', JSON.stringify(yeni));
  };

  const veriGetir = async (sessiz = false) => {
    if (!sessiz) {
      setYukleniyor(true);
      finansYuklendiRef.current = false;
      sistemVerisiYuklendiRef.current = false;
    }
    try {
      const kayitliAdminKodu = localStorage.getItem('aktifAdminKodu') || '';
      const kayitliSehir = localStorage.getItem('aktifSehir') || aktifAdmin?.sehir || 'izmir';
      
      const isVIP = kayitliAdminKodu === 'mankoman' || aktifAdmin?.admin_kodu === 'mankoman';
      const sehirKalkan = kayitliSehir;
      const enYakinHaftaNo = haftaNoHesapla(Date.now());
      
      let maclarVerisi: any[] = []; let sayfa = 0; const limit = 1000; let veriKaldimi = true;
      while (veriKaldimi) {
        let query = supabase.from('musabakalar').select('*').range(sayfa * limit, (sayfa + 1) * limit - 1);
        if (!isVIP) query = query.eq('sehir', sehirKalkan);
        
        const { data, error } = await query;
        if (error) break;
        if (data && Array.isArray(data) && data.length > 0) {
          maclarVerisi = [...maclarVerisi, ...data];
          if (data.length < limit) veriKaldimi = false; else sayfa++;
        } else { veriKaldimi = false; }
      }
      setSezonlukMaclar(maclarVerisi || []);
      gruplariGuncelle(maclarVerisi || []);
      
      let komiserQuery = supabase.from('komiserler').select('komiser_id, ad_soyad, sehir, pgl_denetcisi');
      if (!isVIP) komiserQuery = komiserQuery.eq('sehir', sehirKalkan);
      const { data: komiserlerData } = await komiserQuery;
      if (komiserlerData) setTumKomiserler(komiserlerData || []);

     // Gelecek haftaların ve uzun süreli mazeretlerin tamamını çek
      let mazeretQuery = supabase.from('mazeretler').select('*').gte('hafta_no', enYakinHaftaNo + 1);
      if (!isVIP) mazeretQuery = mazeretQuery.eq('sehir', sehirKalkan);
      const { data: mazeretData } = await mazeretQuery;
      if (mazeretData) setTumMazeretler(mazeretData || []);

      let talepQuery = supabase.from('sifre_talepleri').select('*').eq('durum', 'bekliyor').order('created_at', { ascending: false });
      if (!isVIP) talepQuery = talepQuery.eq('sehir', sehirKalkan);
      const { data: taleplerData } = await talepQuery;
      if (taleplerData) setSifreTalepleri(taleplerData);

      if (sistemYonetimModalAcikRef.current) {
        const { data: statuData } = await supabase.from('lig_statuleri').select('*');
        if (statuData) setTumStatuler(statuData || []);
      }
      if (finansModalAcikRef.current) {
        let finansQuery = supabase.from('komiser_finans').select('*');
        if (!isVIP) finansQuery = finansQuery.eq('sehir', sehirKalkan);
        const { data: fData, error: fError } = await finansQuery;
        if (!fError && fData) {
          setFinansVerileri(fData || []);
          finansYuklendiRef.current = true;
        }
      }
      sonRadarZamaniRef.current = Date.now();
    } catch (err) { console.error(err); }
    if (!sessiz) setYukleniyor(false);
  };

  // 🔥 KOTA DOSTU AKILLI RADAR: ARKA PLANDA UYUR, SADECE AKTİF HAFTAYI TARAR 🔥
  const akilliRadarTarama = async () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (radarCalisiyorRef.current) return;
    radarCalisiyorRef.current = true;

    try {
      const kayitliAdminKodu = localStorage.getItem('aktifAdminKodu') || '';
      const kayitliSehir = localStorage.getItem('aktifSehir') || aktifAdmin?.sehir || 'izmir';
      const isVIP = kayitliAdminKodu === 'mankoman' || aktifAdmin?.admin_kodu === 'mankoman';
      const sehirKalkan = kayitliSehir;
      const enYakinHaftaNo = haftaNoHesapla(Date.now());

      // 1. Şifre sıfırlama taleplerini kontrol et
      let talepQuery = supabase.from('sifre_talepleri').select('*').eq('durum', 'bekliyor').order('created_at', { ascending: false });
      if (!isVIP) talepQuery = talepQuery.eq('sehir', sehirKalkan);
      const { data: taleplerData } = await talepQuery;
      if (taleplerData) setSifreTalepleri(taleplerData);

      // 2. Yalnızca mazeret günlerinde (Pazar-Pazartesi-Salı) veya sekme açıksa gelecek hafta mazeretlerini kontrol et
      const gun = new Date().getDay();
      if (kategoriMazeretAcikRef.current || gun === 0 || gun === 1 || gun === 2) {
        let mazeretQuery = supabase.from('mazeretler').select('*').gte('hafta_no', enYakinHaftaNo + 1);
        if (!isVIP) mazeretQuery = mazeretQuery.eq('sehir', sehirKalkan);
        const { data: mazeretData } = await mazeretQuery;
        if (mazeretData) setTumMazeretler(mazeretData || []);
      }

      // 3. Tüm sezonu indirmek yerine SADECE aktif hafta, görüntülenen hafta ve açık kalan maçları tara
      const mevcutMaclar = sezonlukMaclarRef.current || [];
      let enBuyukId = 0;
      const izlenenIdler: number[] = [];

      mevcutMaclar.forEach((m: any) => {
        const mId = Number(m?.id || 0);
        if (mId > enBuyukId) enBuyukId = mId;
        if (!m?.tarih) return;

        const mHafta = haftaNoHesapla(cumaBul(m.tarih));
        const aktifVeyaSeciliHaftaMi = mHafta === enYakinHaftaNo || (goruntulenenHaftaRef.current !== null && mHafta === goruntulenenHaftaRef.current);
        const islemEksikMi = m.mac_durumu !== 'iptal_edildi' && (!m.tebellug_edildi || !m.skor_girildi || (detayliRaporGosterilirMi(m.kategori_adi) && !parseDetay(m.tff_rapor_detaylari)?.detayli_kaydedildi));

        if ((aktifVeyaSeciliHaftaMi || islemEksikMi) && mId > 0) {
          izlenenIdler.push(mId);
        }
      });

      const tazeMaclarMap = new Map<number, any>();
      const parcaBoyutu = 150;
      for (let i = 0; i < izlenenIdler.length; i += parcaBoyutu) {
        const parca = izlenenIdler.slice(i, i + parcaBoyutu);
        const { data: guncelParca, error: parcaErr } = await supabase.from('musabakalar').select('*').in('id', parca);
        if (!parcaErr && guncelParca && Array.isArray(guncelParca)) {
          guncelParca.forEach((gm: any) => tazeMaclarMap.set(Number(gm.id), gm));
        }
      }

      let yeniMacSorgu = supabase.from('musabakalar').select('*').gt('id', enBuyukId);
      if (!isVIP) yeniMacSorgu = yeniMacSorgu.eq('sehir', sehirKalkan);
      const { data: yeniEklenenler, error: yeniErr } = await yeniMacSorgu;

      if (tazeMaclarMap.size > 0 || (!yeniErr && yeniEklenenler && yeniEklenenler.length > 0)) {
        const birlesikListe = mevcutMaclar.map((m: any) => tazeMaclarMap.get(Number(m.id)) || m);
        if (!yeniErr && yeniEklenenler && yeniEklenenler.length > 0) {
          const mevcutIdSet = new Set(birlesikListe.map((m: any) => Number(m.id)));
          yeniEklenenler.forEach((ym: any) => {
            if (!mevcutIdSet.has(Number(ym.id))) birlesikListe.push(ym);
          });
        }
        setSezonlukMaclar(birlesikListe);
        gruplariGuncelle(birlesikListe);
      }

      sonRadarZamaniRef.current = Date.now();
    } catch (err) { console.error(err); }
    finally { radarCalisiyorRef.current = false; }
  };

  useEffect(() => {
      if (!girisYapildi || !otomatikYenile) return;

      const radar = setInterval(() => {
          akilliRadarTarama();
      }, 60000);

      const gorunurlukDegisti = () => {
          if (document.visibilityState === 'visible' && Date.now() - sonRadarZamaniRef.current > 20000) {
              akilliRadarTarama();
          }
      };
      document.addEventListener('visibilitychange', gorunurlukDegisti);

      return () => { 
          clearInterval(radar);
          document.removeEventListener('visibilitychange', gorunurlukDegisti);
      };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girisYapildi, otomatikYenile]);

  const komiserIsmiBul = (id: any) => {
    if (!id || id === 'null' || id === '') return 'Atanmamış';
    const komiser = (tumKomiserler || []).find(k => String(k?.komiser_id) === String(id))
    return komiser?.ad_soyad || 'Atanmamış'
  }

  const sifreTalebiniOnayla = async (talepId: number, komiserId: string) => {
      const atananSifre = yeniSifreler[talepId] !== undefined ? yeniSifreler[talepId] : '1923'; 
      
      if (atananSifre.length !== 4 || !/^\d+$/.test(atananSifre)) {
          alert("Şifre 4 haneli RAKAM olmalıdır!"); return;
      }
      if (!window.confirm(`${komiserId} sicilli komiserin şifresi ${atananSifre} olarak güncellenecektir. Onaylıyor musunuz?`)) return;

      setTalepIslemiYapiliyor(talepId);
      try {
          const { error: komiserError } = await supabase.from('komiserler').update({ sifre: atananSifre }).eq('komiser_id', komiserId);
          if (komiserError) throw komiserError;

          const { error: talepError } = await supabase.from('sifre_talepleri').update({ durum: 'onaylandi' }).eq('id', talepId);
          if (talepError) throw talepError;

          alert(`✅ İşlem Başarılı! Komiserin yeni şifresi ${atananSifre} oldu.`);
          setSifreTalepleri(prev => prev.filter(t => t.id !== talepId));
      } catch (error: any) { alert("Hata oluştu: " + error.message); }
      setTalepIslemiYapiliyor(null);
  }
  
  const sifreTalebiniReddet = async (talepId: number) => {
      if (!window.confirm("Bu talebi iptal etmek / reddetmek istediğinize emin misiniz?")) return;
      setTalepIslemiYapiliyor(talepId);
      try {
          await supabase.from('sifre_talepleri').update({ durum: 'reddedildi' }).eq('id', talepId);
          setSifreTalepleri(prev => prev.filter(t => t.id !== talepId));
      } catch (error) {}
      setTalepIslemiYapiliyor(null);
  }
  const PGL_DENETCI_ISIMLERI = [
      'SERVET KAYA',
      'SELÇUK SEZER',
      'VOLKAN KARACA AKDOĞAN',
      'ALİ DAĞÇEVİREN',
      'FIRAT GAZİLER',
      'SERHAT ÇÖLGEÇEN'
  ];

  const isPglDenetcisiGorevi = (mac: any) => {
      if (!mac) return false;
      const katBuyuk = turkceBuyukHarf(mac.kategori_adi);
      const isPGLveyaBAL =
          katBuyuk.includes('PGL') ||
          katBuyuk.includes('P.G.L') ||
          katBuyuk.includes('PROFESYONELLİĞE GEÇİŞ') ||
          katBuyuk.includes('BAL') ||
          katBuyuk.includes('BÖLGESEL');

      if (!isPGLveyaBAL) return false;

      const kodBuyuk = turkceBuyukHarf(mac.mac_kodu || '');
      if (kodBuyuk.includes('DENETÇİ')) return true;

      const komiserKaydi = (tumKomiserler || []).find((k: any) => String(k?.komiser_id) === String(mac?.komiser_id));
      if (komiserKaydi?.pgl_denetcisi === true) return true;

      const komiserAdi = turkceBuyukHarf(komiserKaydi?.ad_soyad || '').replace(/\s+/g, ' ').trim();
      return PGL_DENETCI_ISIMLERI.some((isim) => komiserAdi.includes(isim));
  };

  // 🔥 ÇELİK KASA KONTROL MOTORU (P.G.L DENETÇİSİ ASLA GİREMEZ, SAHA KOMİSERİ AMATÖR GİRER) 🔥
  const isHakedisTamam = (mac: any) => {
      if (!mac || !mac.skor_girildi) return false;

      // ⛔ KESİN KURAL: P.G.L Denetçileri bordroya ASLA giremez!
      if (isPglDenetcisiGorevi(mac)) return false;
      
      const katBuyuk = turkceBuyukHarf(mac.kategori_adi);
      const anaKat = getAnaKategori(mac.kategori_adi);
      const isBAL = katBuyuk.includes('BAL') || katBuyuk.includes('BÖLGESEL');
      const isPGL = katBuyuk.includes('PGL') || katBuyuk.includes('P.G.L') || katBuyuk.includes('PROFESYONELLİĞE GEÇİŞ');
      
      if (anaKat === 'amator' && !isBAL && !isPGL) {
          const detay = parseDetay(mac.tff_rapor_detaylari);
          if (!detay.detayli_kaydedildi) return false;
      }
      return true;
  };

  const tumAylarSet = new Set<string>();
  sezonlukMaclar.forEach(m => {
      if (m.mac_durumu === 'iptal_edildi' || !isBordroKategori(m.kategori_adi) || !m.komiser_id) return;
      if (!isHakedisTamam(m)) return; // ⛔ ÇELİK KASA FİLTRESİ
      const ay = getAyYil(m.tarih);
      if (ay) tumAylarSet.add(ay);
  });
  const aylarListesi = Array.from(tumAylarSet).sort((a,b)=>b.localeCompare(a));
  const aylarIsim = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];

  let seciliAyBordroData: any[] = [];
  if (seciliBordroAy) {
      const ozet: Record<string, any> = {};
      sezonlukMaclar.forEach(mac => {
          if (mac.mac_durumu === 'iptal_edildi' || !isBordroKategori(mac.kategori_adi) || !mac.komiser_id || mac.komiser_id === 'null' || mac.komiser_id === '') return;
          if (!isHakedisTamam(mac)) return; // ⛔ ÇELİK KASA FİLTRESİ
          const ayYil = getAyYil(mac.tarih);
          if (ayYil === seciliBordroAy) {
              if (!ozet[mac.komiser_id]) {
                   const komiser = tumKomiserler.find(k=>String(k.komiser_id)===String(mac.komiser_id));
                   const finans = finansVerileri.find(f=>String(f.komiser_id)===String(mac.komiser_id)) || {};
                   ozet[mac.komiser_id] = {
                       komiser_id: mac.komiser_id,
                       ad_soyad: komiser?.ad_soyad || 'Bilinmeyen Komiser',
                       tc: finans.tc_kimlik || '',
                       banka: finans.banka_adi || '',
                       sube: finans.sube_kodu || '',
                       hesap: finans.hesap_no || '',
                       iban: finans.iban || '',
                       profCount: 0,
                       amatorCount: 0,
                       maclar: []
                   }
              }
              if (getAnaKategori(mac.kategori_adi) === 'profesyonel') {
                  ozet[mac.komiser_id].profCount++;
              } else {
                  ozet[mac.komiser_id].amatorCount++;
              }
              ozet[mac.komiser_id].maclar.push(mac);
          }
      });
      seciliAyBordroData = Object.values(ozet).sort((a,b) => a.ad_soyad.localeCompare(b.ad_soyad));
  }

  

  // ============================================================================
  // 🎨 "SK BÜLTEN ŞABLON.XLSX" BİREBİR RENKLİ, A-Z SIRALI VE KUSURSUZ .XLSX MOTORU
  // ============================================================================
  const xlsxDosyasiIndir = (wb: any, dosyaAdi: string) => {
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = dosyaAdi.endsWith('.xlsx') ? dosyaAdi : `${dosyaAdi}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const xmlEscape = (deger: any): string => {
      return String(deger ?? '')
          .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');
  };

  const sutunHarfiBul = (index: number): string => {
      let n = index;
      let harf = '';
      while (n >= 0) {
          harf = String.fromCharCode((n % 26) + 65) + harf;
          n = Math.floor(n / 26) - 1;
      }
      return harf;
  };

  const crc32Tablo = (() => {
      const tablo = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
          let c = i;
          for (let k = 0; k < 8; k++) {
              c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
          }
          tablo[i] = c >>> 0;
      }
      return tablo;
  })();

  const crc32Hesapla = (veri: Uint8Array): number => {
      let crc = 0xFFFFFFFF;
      for (let i = 0; i < veri.length; i++) {
          crc = crc32Tablo[(crc ^ veri[i]) & 0xFF] ^ (crc >>> 8);
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
  };

  const veriyiSikistir = async (veri: Uint8Array): Promise<{ bytes: Uint8Array; method: number }> => {
      try {
          const CS = typeof window !== 'undefined' ? (window as any).CompressionStream : undefined;
          if (CS) {
              const cs = new CS('deflate-raw');
              const writer = cs.writable.getWriter();
              writer.write(veri);
              writer.close();
              const parcalar: Uint8Array[] = [];
              const reader = cs.readable.getReader();
              let toplam = 0;
              while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) {
                      parcalar.push(value);
                      toplam += value.length;
                  }
              }
              const sonuc = new Uint8Array(toplam);
              let offset = 0;
              for (const p of parcalar) {
                  sonuc.set(p, offset);
                  offset += p.length;
              }
              return { bytes: sonuc, method: 8 };
          }
      } catch (e) {}
      return { bytes: veri, method: 0 };
  };

  interface XlsxHucre {
      v: string | number;
      s: number;
  }

  interface RenkliXlsxAyar {
      dosyaAdi: string;
      sekmeAdi: string;
      sutunGenislikleri: number[];
      satirlar: { yukseklik?: number; hucreler: XlsxHucre[] }[];
      autoFilterRef?: string;
      birlesikHucreler?: string[];
  }

  const kontrolLigNevisi = (kategoriAdi: any, sehir: string = 'izmir'): { gecerli: boolean; onerilen: string; aciklama: string } => {
      const analiz = akilliLigGumrukMotoru(kategoriAdi, sehir);
      if (analiz.durum === 'tam_uyumlu') {
          return { gecerli: true, onerilen: analiz.kategori, aciklama: '' };
      }
      if (analiz.durum === 'otomatik_duzeltildi') {
          return {
              gecerli: false,
              onerilen: analiz.kategori,
              aciklama: `"${analiz.hamDeger}" standart şablon dışı (Önerilen: ${analiz.kategori}).`
          };
      }
      if (analiz.durum === 'belirsiz_yas') {
          return {
              gecerli: false,
              onerilen: `${analiz.secenekYerel} veya ${analiz.secenekGelisim}`,
              aciklama: analiz.aciklama
          };
      }
      return {
          gecerli: false,
          onerilen: sehirBilgisiCoz(sehir).ilAdi + ' U14 LİGİ',
          aciklama: analiz.aciklama
      };
  };

  const getGunExcelStilCifti = (tarihStr: any): { orta: number; sol: number } => {
      try {
          const dStr = String(tarihStr || '').trim();
          let y = 0, m = 0, dNum = 0;
          if (dStr.includes('.')) {
              const p = dStr.split('.');
              if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
              else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
          } else if (dStr.includes('/')) {
              const p = dStr.split('/');
              if (p.length === 3) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
              else if (p.length === 2) { dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear(); }
          } else if (dStr.includes('-')) {
              const p = dStr.split('-');
              if (p.length === 3) {
                  if (p[0].length === 4) { y = Number(p[0]); m = Number(p[1]) - 1; dNum = Number(p[2]); }
                  else { dNum = Number(p[0]); m = Number(p[1]) - 1; y = Number(p[2]); }
              } else if (p.length === 2) {
                  dNum = Number(p[0]); m = Number(p[1]) - 1; y = new Date().getFullYear();
              }
          }
          if (!y) return { orta: 3, sol: 4 };
          const day = new Date(y, m, dNum).getDay();
          if (day === 0) return { orta: 5, sol: 6 };
          if (day === 1) return { orta: 7, sol: 8 };
          if (day === 2) return { orta: 9, sol: 10 };
          if (day === 3) return { orta: 11, sol: 12 };
          if (day === 4) return { orta: 13, sol: 14 };
          if (day === 5) return { orta: 15, sol: 16 };
          return { orta: 3, sol: 4 };
      } catch (e) {
          return { orta: 3, sol: 4 };
      }
  };

  const ozelRenkliXlsxIndir = async (ayar: RenkliXlsxAyar) => {
      const temizSekmeAdi = (ayar.sekmeAdi || 'Bulten').replace(/[\\/?*[\]:]/g, ' ').trim().substring(0, 31) || 'Bulten';
      const encoder = new TextEncoder();

      const paylasilanMetinler: string[] = [];
      const metinHaritasi = new Map<string, number>();
      let toplamMetinSayisi = 0;

      const metinIndexAl = (metin: string): number => {
          toplamMetinSayisi++;
          const mevcut = metinHaritasi.get(metin);
          if (mevcut !== undefined) return mevcut;
          const yeniIdx = paylasilanMetinler.length;
          paylasilanMetinler.push(metin);
          metinHaritasi.set(metin, yeniIdx);
          return yeniIdx;
      };

      const sonSatirNo = Math.max(1, ayar.satirlar.length);
      const sonSutunHarf = sutunHarfiBul(Math.max(0, ayar.sutunGenislikleri.length - 1));
      const boyutRef = `A1:${sonSutunHarf}${sonSatirNo}`;

      const colsXml = `<cols>${ayar.sutunGenislikleri.map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;

      const satirlarXml = ayar.satirlar.map((satir, rIdx) => {
          const rNo = rIdx + 1;
          const htAttr = satir.yukseklik ? ` ht="${satir.yukseklik}" customHeight="1"` : '';
          const hucreXml = satir.hucreler.map((h, cIdx) => {
              const cRef = `${sutunHarfiBul(cIdx)}${rNo}`;
              if (typeof h.v === 'number' && Number.isFinite(h.v)) {
                  return `<c r="${cRef}" s="${h.s}"><v>${h.v}</v></c>`;
              }
              const sIdx = metinIndexAl(String(h.v ?? ''));
              return `<c r="${cRef}" s="${h.s}" t="s"><v>${sIdx}</v></c>`;
          }).join('');
          return `<row r="${rNo}"${htAttr}>${hucreXml}</row>`;
      }).join('');

      const autoFilterXml = ayar.autoFilterRef ? `<autoFilter ref="${ayar.autoFilterRef}"/>` : '';
      const mergeXml = (ayar.birlesikHucreler && ayar.birlesikHucreler.length > 0)
          ? `<mergeCells count="${ayar.birlesikHucreler.length}">${ayar.birlesikHucreler.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
          : '';

      const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <dimension ref="${boyutRef}"/>
    <sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>
    <sheetFormatPr defaultRowHeight="18"/>
    ${colsXml}
    <sheetData>${satirlarXml}</sheetData>
    ${autoFilterXml}
    ${mergeXml}
</worksheet>`;

      const sstXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${toplamMetinSayisi}" uniqueCount="${paylasilanMetinler.length}">
    ${paylasilanMetinler.map(s => `<si><t xml:space="preserve">${xmlEscape(s)}</t></si>`).join('')}
</sst>`;

      const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <fonts count="10">
        <font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
        <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FFDC2626"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FF059669"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FF0891B2"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FFEA580C"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FF9333EA"/><name val="Arial"/></font>
        <font><b/><sz val="10"/><color rgb="FFDB2777"/><name val="Arial"/></font>
    </fonts>
    <fills count="4">
        <fill><patternFill patternType="none"/></fill>
        <fill><patternFill patternType="gray125"/></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF000000"/><bgColor indexed="64"/></patternFill></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    </fills>
    <borders count="2">
        <border><left/><right/><top/><bottom/><diagonal/></border>
        <border>
            <left style="thin"><color rgb="FFCBD5E1"/></left>
            <right style="thin"><color rgb="FFCBD5E1"/></right>
            <top style="thin"><color rgb="FFCBD5E1"/></top>
            <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
            <diagonal/>
        </border>
    </borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="18">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="6" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="6" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
        <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
        <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    </cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    <dxfs count="0"/>
</styleSheet>`;

      const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

      const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

      const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
    <sheets><sheet name="${xmlEscape(temizSekmeAdi)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

      const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

      const dosyalar = [
          { ad: '[Content_Types].xml', icerik: contentTypesXml },
          { ad: '_rels/.rels', icerik: rootRelsXml },
          { ad: 'xl/workbook.xml', icerik: workbookXml },
          { ad: 'xl/_rels/workbook.xml.rels', icerik: workbookRelsXml },
          { ad: 'xl/styles.xml', icerik: stylesXml },
          { ad: 'xl/sharedStrings.xml', icerik: sstXml },
          { ad: 'xl/worksheets/sheet1.xml', icerik: sheetXml }
      ];

      const yerelParcalar: Uint8Array[] = [];
      const merkezParcalar: Uint8Array[] = [];
      let yerelOffset = 0;

      for (const d of dosyalar) {
          const adBytes = encoder.encode(d.ad);
          const hamBytes = encoder.encode(d.icerik);
          const crc = crc32Hesapla(hamBytes);
          const { bytes: sikismisBytes, method } = await veriyiSikistir(hamBytes);

          const localHeader = new Uint8Array(30 + adBytes.length);
          const lv = new DataView(localHeader.buffer);
          lv.setUint32(0, 0x04034b50, true);
          lv.setUint16(4, 20, true);
          lv.setUint16(6, 0, true);
          lv.setUint16(8, method, true);
          lv.setUint16(10, 0x4000, true);
          lv.setUint16(12, 0x5CC1, true);
          lv.setUint32(14, crc, true);
          lv.setUint32(18, sikismisBytes.length, true);
          lv.setUint32(22, hamBytes.length, true);
          lv.setUint16(26, adBytes.length, true);
          lv.setUint16(28, 0, true);
          localHeader.set(adBytes, 30);

          const centralHeader = new Uint8Array(46 + adBytes.length);
          const cv = new DataView(centralHeader.buffer);
          cv.setUint32(0, 0x02014b50, true);
          cv.setUint16(4, 20, true);
          cv.setUint16(6, 20, true);
          cv.setUint16(8, 0, true);
          cv.setUint16(10, method, true);
          cv.setUint16(12, 0x4000, true);
          cv.setUint16(14, 0x5CC1, true);
          cv.setUint32(16, crc, true);
          cv.setUint32(20, sikismisBytes.length, true);
          cv.setUint32(24, hamBytes.length, true);
          cv.setUint16(28, adBytes.length, true);
          cv.setUint16(30, 0, true);
          cv.setUint16(32, 0, true);
          cv.setUint16(34, 0, true);
          cv.setUint16(36, 0, true);
          cv.setUint32(38, 0, true);
          cv.setUint32(42, yerelOffset, true);
          centralHeader.set(adBytes, 46);

          yerelParcalar.push(localHeader, sikismisBytes);
          merkezParcalar.push(centralHeader);
          yerelOffset += localHeader.length + sikismisBytes.length;
      }

      const merkezBoyut = merkezParcalar.reduce((t, p) => t + p.length, 0);
      const eocd = new Uint8Array(22);
      const ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(4, 0, true);
      ev.setUint16(6, 0, true);
      ev.setUint16(8, dosyalar.length, true);
      ev.setUint16(10, dosyalar.length, true);
      ev.setUint32(12, merkezBoyut, true);
      ev.setUint32(16, yerelOffset, true);
      ev.setUint16(20, 0, true);

      const tumParcalar = [...yerelParcalar, ...merkezParcalar, eocd];
      const toplamUzunluk = tumParcalar.reduce((t, p) => t + p.length, 0);
      const zipBuffer = new Uint8Array(toplamUzunluk);
      let pos = 0;
      for (const p of tumParcalar) {
          zipBuffer.set(p, pos);
          pos += p.length;
      }

      const blob = new Blob([zipBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = ayar.dosyaAdi.endsWith('.xlsx') ? ayar.dosyaAdi : `${ayar.dosyaAdi}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const topluBordroExcelIndir = () => {
      if (seciliAyBordroData.length === 0) return;
      const sehirAdi = turkceBuyukHarf(aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'SUBE');

      const baslikSatiri = [`${seciliBordroAy} DÖNEMİ KOMİSER BORDROLAR VE HAKEDİŞ LİSTESİ`, '', '', '', '', '', '', '', '', ''];
      const kolonBasliklari = ['SIRA', 'ADI SOYADI', 'T.C. KİMLİK', 'BANKA ADI', 'ŞUBE KODU', 'HESAP NO', 'IBAN NO', 'PROF. MAÇ', 'AMATÖR MAÇ', 'TOPLAM GÖREV'];

      const satirlar = seciliAyBordroData.map((k: any, idx: number) => [
          idx + 1,
          String(turkceBuyukHarf(k.ad_soyad)),
          String(k.tc || '-'),
          String(turkceBuyukHarf(k.banka || '-')),
          String(k.sube || '-'),
          String(k.hesap || '-'),
          String(k.iban || '-'),
          Number(k.profCount || 0),
          Number(k.amatorCount || 0),
          Number((k.profCount || 0) + (k.amatorCount || 0))
      ]);

      const ws = XLSX.utils.aoa_to_sheet([baslikSatiri, kolonBasliklari, ...satirlar]);
      ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 9 } }];
      ws['!cols'] = [
          { wch: 7 }, { wch: 28 }, { wch: 15 }, { wch: 18 }, { wch: 16 },
          { wch: 16 }, { wch: 32 }, { wch: 12 }, { wch: 13 }, { wch: 15 }
      ];
      ws['!autofilter'] = { ref: `A2:J${satirlar.length + 2}` };

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Bordro Hakedis');
      xlsxDosyasiIndir(wb, `TFF_${sehirAdi}_Komiser_Odemeleri_${seciliBordroAy}.xlsx`);
  };

  const komiserListesiniExceleIndir = () => {
      if (!tumKomiserler || tumKomiserler.length === 0) {
          alert("Sistemde kayıtlı komiser bulunmuyor!");
          return;
      }

      const sehirAdi = turkceBuyukHarf(aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'SUBE');
      const siraliKomiserler = [...tumKomiserler].sort((a, b) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR'));

      const baslikSatiri = [`${sehirAdi} ŞUBESİ SAHA KOMİSERLERİ LİSTESİ`, '', ''];
      const kolonBasliklari = ['SIRA', 'SİCİL NUMARASI', 'ADI SOYADI'];
      const satirlar = siraliKomiserler.map((k: any, idx: number) => [
          idx + 1,
          String(k.komiser_id || ''),
          String(turkceBuyukHarf(k.ad_soyad))
      ]);

      const ws = XLSX.utils.aoa_to_sheet([baslikSatiri, kolonBasliklari, ...satirlar]);
      ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
      ws['!cols'] = [{ wch: 8 }, { wch: 18 }, { wch: 34 }];
      ws['!autofilter'] = { ref: `A2:C${satirlar.length + 2}` };

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Komiser Listesi');
      xlsxDosyasiIndir(wb, `TFF_${sehirAdi}_Tum_Komiser_Listesi.xlsx`);
  };

  const adminBordroIndirYazdir = () => {
      const element = document.getElementById(`admin-bordro-print-area`);
      if (!element) { alert("Bordro ekranda bulunamadı."); return; }
      try {
          const printWindow = window.open('', '_blank');
          if (!printWindow) { alert("Lütfen tarayıcınızın 'Açılır Pencere' engelleyicisini kapatın."); return; }
          const reportHtml = element.outerHTML;
          const doc = printWindow.document;

          doc.write(`
              <!DOCTYPE html>
              <html>
              <head>
                  <title>Bordro_${acikAdminBordroKomiser?.ad_soyad}_${seciliBordroAy}</title>
                  <meta charset="utf-8">
                  <script src="https://cdn.tailwindcss.com"></script>
                  <style>
                      @media print {
                          @page { margin: 8mm; size: A4 portrait; }
                          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background-color: white !important; margin: 0 !important; padding: 0 !important; }
                          .tff-no-print { display: none !important; }
                          .mobile-zoom { zoom: 0.90 !important; transform: none !important; } 
                      }
                      body { font-family: Arial, sans-serif; background: #ffffff; color: #000000; }
                      table { width: 100%; border-collapse: collapse; }
                      th, td { border: 1px solid black; padding: 4px; }
                  </style>
              </head>
              <body>
                  <div style="width: 100%; max-width: 800px; margin: 0 auto; background: white;">
                      ${reportHtml}
                  </div>
                  <script>
                      setTimeout(function() { window.print(); window.close(); }, 1000);
                  </script>
              </body>
              </html>
          `);
          doc.close();
      } catch (err) { alert("PDF ekranı hazırlanırken sorun oluştu."); }
  };

  const aktifHaftaGoster = goruntulenenHafta !== null ? goruntulenenHafta : 0;
  const siraliBultenMaclari = [...(haftalikGruplar[aktifHaftaGoster] || [])].sort((a, b) => {
      const kA = String(komiserIsmiBul(a?.komiser_id) || '').trim();
      const kB = String(komiserIsmiBul(b?.komiser_id) || '').trim();
      const komiserFarki = kA.localeCompare(kB, 'tr-TR');
      if (komiserFarki !== 0) return komiserFarki;
      return getZaman(a) - getZaman(b);
  });

  const indirExcel = () => {
      const sonucModu = bultenTab === 'sonuc';
      const kolonBasliklari = sonucModu
          ? ['SIRA', 'KOD', 'TARİH', 'GÜN', 'SAAT', 'LİG / KLASMAN', 'EV SAHİBİ TAKIM', 'EV SKOR', 'MİSAFİR TAKIM', 'MİS. SKOR', 'SAHA KOMİSERİ ADI', 'SAHA', 'DURUM']
          : ['SIRA', 'KOD', 'TARİH', 'GÜN', 'SAAT', 'LİG / KLASMAN', 'EV SAHİBİ TAKIM', 'MİSAFİR TAKIM', 'SAHA KOMİSERİ ADI', 'SAHA'];

      const satirlarVerisi: { yukseklik?: number; hucreler: XlsxHucre[] }[] = [];
      const hataliLigUyariListesi: string[] = [];
      const aktifIlKodu = aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'izmir';

      const baslikMetni = `${goruntulenenHafta}. HAFTA ${sonucModu ? 'TOPLU MÜSABAKA SONUÇLARI' : 'MÜSABAKA GÖREV LİSTESİ'}`;
      satirlarVerisi.push({
          yukseklik: 26,
          hucreler: kolonBasliklari.map((_, i) => ({ v: i === 0 ? baslikMetni : '', s: 17 }))
      });

      satirlarVerisi.push({
          yukseklik: 22,
          hucreler: kolonBasliklari.map(baslik => ({ v: baslik, s: 1 }))
      });

      siraliBultenMaclari.forEach((m: any, idx: number) => {
          const komiser = String(turkceBuyukHarf(komiserIsmiBul(m.komiser_id)));
          const isIptal = m.mac_durumu === 'iptal_edildi';
          let evSkor: any = m.skor_girildi && m.ev_sahibi_skor !== null && m.ev_sahibi_skor !== undefined ? Number(m.ev_sahibi_skor) : '-';
          let misSkor: any = m.skor_girildi && m.misafir_skor !== null && m.misafir_skor !== undefined ? Number(m.misafir_skor) : '-';

          if (isIptal) { evSkor = 'İPTAL'; misSkor = 'İPTAL'; }

          let durum = '-';
          if (m.olay_durumu === 'emniyetlik_olay') durum = 'EMNİYETLİK';
          else if (m.olay_durumu === 'teknik_olay') durum = 'İHRAÇ VAR';
          else if (m.olay_durumu === 'olaysiz') durum = 'OLAYSIZ';

          if (m.mac_durumu === 'takimlar_cikmadi') durum = 'ÇIKMADI';
          else if (m.mac_durumu === 'yarida_kaldi') durum = 'YARIDA KALDI';
          else if (isIptal) durum = 'İPTAL';

          const tarihStr = String(guvenliTarih(m.tarih));
          const gunStr = String(getGunIsmi(m.tarih) || '-');
          const saatStr = String(guvenliSaat(m.saat));
          const ligStr = String(turkceBuyukHarf(m.kategori_adi || '-'));

          const neviKontrol = kontrolLigNevisi(m.kategori_adi, aktifIlKodu);
          if (!neviKontrol.gecerli && m.kategori_adi) {
              hataliLigUyariListesi.push(`• Kod ${formatMacKodu(m.mac_kodu)}: ${neviKontrol.aciklama}`);
          }

          const evStr = String(turkceBuyukHarf(m.ev_sahibi || '-'));
          const misStr = String(turkceBuyukHarf(m.misafir_takim || '-'));
          const sahaStr = String(turkceBuyukHarf(m.saha || '-'));
          const kodStr = String(formatMacKodu(m.mac_kodu));

          const { orta: sOrta, sol: sSol } = getGunExcelStilCifti(m.tarih);

          const satirHucreleri: XlsxHucre[] = sonucModu ? [
              { v: idx + 1, s: sOrta },
              { v: kodStr, s: sOrta },
              { v: tarihStr, s: sOrta },
              { v: gunStr, s: sOrta },
              { v: saatStr, s: sOrta },
              { v: ligStr, s: sSol },
              { v: evStr, s: sSol },
              { v: evSkor, s: sOrta },
              { v: misStr, s: sSol },
              { v: misSkor, s: sOrta },
              { v: komiser, s: sSol },
              { v: sahaStr, s: sSol },
              { v: durum, s: sOrta }
          ] : [
              { v: idx + 1, s: sOrta },
              { v: kodStr, s: sOrta },
              { v: tarihStr, s: sOrta },
              { v: gunStr, s: sOrta },
              { v: saatStr, s: sOrta },
              { v: ligStr, s: sSol },
              { v: evStr, s: sSol },
              { v: misStr, s: sSol },
              { v: komiser, s: sSol },
              { v: sahaStr, s: sSol }
          ];

          satirlarVerisi.push({ yukseklik: 20, hucreler: satirHucreleri });
      });

      if (hataliLigUyariListesi.length > 0) {
          const gosterilecekUyarilar = hataliLigUyariListesi.slice(0, 8).join('\n');
          alert(`⚠️ LİG NEVİSİ FORMAT UYARISI:\n\nBültende standart şablon dışı lig yazılımı tespit edildi:\n${gosterilecekUyarilar}\n\n(Excel dosyanız yine de indiriliyor, ilgili maç kartlarından lig nevini düzeltebilirsiniz.)`);
      }

      const sutunGenislikleri = sonucModu
          ? [7, 10, 13, 13, 8, 26, 28, 10, 28, 10, 26, 28, 15]
          : [7, 10, 13, 13, 8, 26, 28, 28, 26, 28];

      const sonHarf = sutunHarfiBul(kolonBasliklari.length - 1);
      const ilEtiket = String(aktifIlKodu).toLowerCase() === 'kocaeli' ? 'Kocaeli' : 'İzmir';

      ozelRenkliXlsxIndir({
          dosyaAdi: sonucModu
              ? `TFF_${ilEtiket}_${goruntulenenHafta}_Hafta_Toplu_Sonuclar.xlsx`
              : `${ilEtiket}_Saha_Komiserleri_${goruntulenenHafta}_Hafta_Gorev_Bulteni.xlsx`,
          sekmeAdi: `${goruntulenenHafta}.Hafta Bulten`,
          sutunGenislikleri,
          satirlar: satirlarVerisi,
          autoFilterRef: `A2:${sonHarf}${satirlarVerisi.length}`,
          birlesikHucreler: [`A1:${sonHarf}1`]
      });
  };

  const mazeretleriExceleIndir = async (hedefHaftaNo: number) => {
      try {
          const kayitliAdminKodu = (typeof window !== 'undefined' ? localStorage.getItem('aktifAdminKodu') : '') || '';
          const kayitliSehir = (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || aktifAdmin?.sehir || 'izmir';
          const isVIP = kayitliAdminKodu === 'mankoman' || aktifAdmin?.admin_kodu === 'mankoman';

          let mQuery = supabase.from('mazeretler').select('*').eq('hafta_no', hedefHaftaNo);
          if (!isVIP) mQuery = mQuery.eq('sehir', kayitliSehir);
          const { data: mazeretler, error: errMazeret } = await mQuery;

          if (errMazeret) {
              alert("Veriler çekilirken hata oluştu!");
              return;
          }

          if (!mazeretler || mazeretler.length === 0) {
              alert(`${hedefHaftaNo}. Hafta için henüz mazeret bildiren komiser bulunmuyor.`);
              return;
          }

          let komiserHavuzu = tumKomiserler || [];
          if (komiserHavuzu.length === 0) {
              let kQuery = supabase.from('komiserler').select('komiser_id, ad_soyad');
              if (!isVIP) kQuery = kQuery.eq('sehir', kayitliSehir);
              const { data: kData } = await kQuery;
              komiserHavuzu = kData || [];
          }

          const kolonBasliklari = ['SIRA', 'SİCİL NO', 'AD SOYAD', 'GENEL DURUM', 'MÜSAİTLİK DETAYLARI VE GÜNLER', 'SİSTEM NOTU / AÇIKLAMA'];

          const satirlar = mazeretler.map((m: any, index: number) => {
              const komiser = komiserHavuzu.find((k: any) => String(k.komiser_id) === String(m.komiser_id));
              const adSoyad = komiser ? String(turkceBuyukHarf(komiser.ad_soyad)) : 'BİLİNMEYEN KOMİSER';

              let durumText = "";
              let detayText = "";

              if (m.detaylar?.mod === 'uzun_sureli') {
                  const nedenMap: Record<string, string> = {
                      saglik: 'SAĞLIK / AMELİYAT',
                      sehir_disi: 'ŞEHİR DIŞI / SEYAHAT',
                      is_gorev: 'İŞ / RESMİ GÖREV',
                      diger: 'UZUN SÜRELİ MAZERET'
                  };
                  const nedenAd = nedenMap[m.detaylar?.neden] || 'UZUN SÜRELİ';
                  durumText = m.detaylar?.uzunMod === 'suresiz' ? "İKİNCİ BİLDİRİME KADAR YOK" : "UZUN SÜRELİ MAZERETLİ";
                  detayText = m.detaylar?.uzunMod === 'suresiz'
                      ? `${nedenAd} (İkinci Bildirime Kadar)`
                      : `${nedenAd} (${m.detaylar?.baslangicHafta || hedefHaftaNo}. - ${m.detaylar?.bitisHafta || hedefHaftaNo}. Hafta)`;
              } else if (m.detaylar?.mod === 'yok' || m.komple_yok) {
                  durumText = "TÜM HAFTA MAZERETLİ";
                  detayText = "Görev İstemiyor";
              } else if (m.detaylar?.mod === 'full') {                  durumText = "TÜM HAFTA MÜSAİT";
                  const merkez = m.detaylar.genelMerkez ? "Merkez" : "";
                  const dep = m.detaylar.genelDeplasman ? "Deplasman" : "";
                  detayText = [merkez, dep].filter(Boolean).join(" & ");
              } else if (m.detaylar?.mod === 'secmeli') {
                  durumText = "KISMİ MÜSAİT";
                  const gunler = m.detaylar.gunler || {};
                  const aktifGunler: string[] = [];
                  const gunIsimleri: Record<string, string> = {
                      cuma: 'Cuma', cumartesi: 'Ctesi', pazar: 'Pazar',
                      pazartesi: 'P.tesi', sali: 'Salı', carsamba: 'Çarş.', persembe: 'Perş.'
                  };

                  Object.keys(gunIsimleri).forEach((gKey: string) => {
                      const g = gunler[gKey];
                      if (g && g.active) {
                          let text = gunIsimleri[gKey];
                          const locs: string[] = [];
                          if (g.merkez) locs.push('Mrk');
                          if (g.deplasman) locs.push('Dep');
                          text += ` (${locs.join(',')}) `;
                          if (g.tumGun) text += "[Tüm Gün]";
                          else text += `[${g.baslangic}-${g.bitis}]`;
                          aktifGunler.push(text);
                      }
                  });
                  detayText = aktifGunler.join(" | ");
              }

              return [
                  index + 1,
                  String(m.komiser_id || ''),
                  adSoyad,
                  durumText,
                  detayText || '-',
                  String(m.aciklama || '-')
              ];
          });

          const ws = XLSX.utils.aoa_to_sheet([kolonBasliklari, ...satirlar]);
          ws['!cols'] = [{ wch: 6 }, { wch: 15 }, { wch: 28 }, { wch: 24 }, { wch: 48 }, { wch: 35 }];
          ws['!autofilter'] = { ref: `A1:F${satirlar.length + 1}` };

          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, `${hedefHaftaNo}.Hafta Mazeret`);
          xlsxDosyasiIndir(wb, `${hedefHaftaNo}_Hafta_Mazeret_Raporu.xlsx`);
      } catch (error) {
          console.error(error);
          alert("Excel oluşturulurken beklenmeyen bir hata meydana geldi.");
      }
  };


  const statuKaydetSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setStatuKaydediliyor(true);
      try {
          const payload = {
              kategori_anahtar: String(statuForm.kategori_anahtar || '').toLocaleUpperCase('tr-TR').trim(),
              baslik: statuForm.baslik,
              yas_siniri: statuForm.yas_siniri,
              sure: statuForm.sure,
              devre_arasi: statuForm.devre_arasi,
              top: statuForm.top,
              hakem: statuForm.hakem,
              degisiklik: statuForm.degisiklik,
              beraberlik: statuForm.beraberlik,
              oyuncu_sayisi: statuForm.oyuncu_sayisi,
              yedek_oyuncu_sayisi: statuForm.yedek_oyuncu_sayisi,
              degisiklik_uygulamasi: statuForm.degisiklik_uygulamasi,
              saha_olcusu: statuForm.saha_olcusu,
              en_az_oyuncu_sahaya_cikis: statuForm.en_az_oyuncu_sahaya_cikis,
              en_az_oyuncu_tatil: statuForm.en_az_oyuncu_tatil,
              yabanci_oyuncu: statuForm.yabanci_oyuncu,
              gozlemci: statuForm.gozlemci
          };
          
          if (statuForm.id) {
              const { error } = await supabase.from('lig_statuleri').update(payload).eq('id', statuForm.id);
              if (error) throw error;
              alert("✅ Statü başarıyla GÜNCELLENDİ.");
          } else {
              const { error } = await supabase.from('lig_statuleri').insert([payload]);
              if (error) {
                  if (error.code === '23505') alert("Hata: Bu Kategori Anahtarı zaten var. Lütfen listeden onu bulup düzenleyin.");
                  else throw error;
              } else {
                  alert("✅ Statü başarıyla EKLENDİ.");
              }
          }
          setStatuForm({ id: null, kategori_anahtar: '', baslik: '', yas_siniri: '', sure: '', devre_arasi: '', top: '', degisiklik: '', beraberlik: '', hakem: '', oyuncu_sayisi: '', yedek_oyuncu_sayisi: '', degisiklik_uygulamasi: '', saha_olcusu: '', en_az_oyuncu_sahaya_cikis: '', en_az_oyuncu_tatil: '', yabanci_oyuncu: '', gozlemci: '' });
          veriGetir(true);
      } catch (err: any) { alert("Hata: " + err.message); }
      setStatuKaydediliyor(false);
  }

  const talimatKaydetSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setTalimatKaydediliyor(true);
      try {
          const { data } = await supabase.from('genel_talimatlar').select('id');
          if (data && data.length > 0) {
              const { error } = await supabase.from('genel_talimatlar').update({ metin: genelTalimat }).eq('id', data[0].id);
              if (error) throw error;
          } else {
              const { error } = await supabase.from('genel_talimatlar').insert([{ metin: genelTalimat }]);
              if (error) throw error;
          }
          alert("✅ Genel Usul ve Esaslar (Anayasa) başarıyla GÜNCELLENDİ ve tüm sahaya yayınlandı.");
      } catch (err: any) { alert("Hata: " + err.message); }
      setTalimatKaydediliyor(false);
  }

  const statuSil = async (id: number) => {
      if (window.confirm("Bu statüyü veritabanından TAMAMEN silmek istediğinize emin misiniz?")) {
          await supabase.from('lig_statuleri').delete().eq('id', id);
          veriGetir(true);
      }
  }
  const komiserEkle = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!yeniPersonelAd || !yeniPersonelSicil) return;
      setPersonelEkleniyor(true);
      let islenecekSicil = yeniPersonelSicil.trim();
      const plaka = aktifAdmin?.sehir === 'kocaeli' ? '41' : '35'; // Şehre göre plaka zekası
      if (/^\d{4,10}$/.test(islenecekSicil) && !islenecekSicil.startsWith(plaka)) islenecekSicil = plaka + islenecekSicil;
      try {
          const { error } = await supabase.from('komiserler').insert([{ komiser_id: islenecekSicil, ad_soyad: yeniPersonelAd.toLocaleUpperCase('tr-TR'), sehir: aktifAdmin.sehir }]);
          if (error) { if (error.code === '23505') alert("Hata: Bu sicil numarası zaten kayıtlı!"); else throw error; } 
          else { alert("✅ Komiser eklendi."); setYeniPersonelAd(''); setYeniPersonelSicil(''); veriGetir(true); }
      } catch (err: any) { alert("Hata: " + err.message); }
      setPersonelEkleniyor(false);
  }

  const hakemEkleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if(!yeniHakemAd) return;
      const { error } = await supabase.from('hakemler').insert([{ ad_soyad: yeniHakemAd.toLocaleUpperCase('tr-TR'), sehir: aktifAdmin.sehir }]);
      try {
          const { error } = await supabase.from('hakemler').insert([{ ad_soyad: yeniHakemAd.toLocaleUpperCase('tr-TR') }]);
          if(error) throw error;
          alert("✅ Hakem eklendi!"); setYeniHakemAd(''); veriGetir(true); 
      } catch (err: any) { alert("Hata: " + err.message); }
      setHakemEkleniyor(false);
  }
const [macSilArama, setMacSilArama] = useState('')
  const [macSiliniyorId, setMacSiliniyorId] = useState<number | null>(null)

  const tekilMacSistemdenSil = async (mac: any) => {
      if (!window.confirm(`DİKKAT: ${mac.ev_sahibi} vs ${mac.misafir_takim} maçını sistemden TAMAMEN silmek istediğinize emin misiniz? Bu işlem geri alınamaz!`)) return;
      setMacSiliniyorId(mac.id);
      try {
          const { error } = await supabase.from('musabakalar').delete().eq('id', mac.id);
          if (error) throw error;
          alert("✅ Maç sistemden başarıyla silindi!");
          setMacSilArama('');
          veriGetir(true);
      } catch (err: any) { alert("Hata: " + err.message); }
      setMacSiliniyorId(null);
  }
  const otomatikMacKoduBul = () => {
      if (sezonlukMaclar.length === 0) return '';
      let maxKod = 0;
      sezonlukMaclar.forEach(mac => {
          const kodNum = parseInt(mac.mac_kodu);
          if (!isNaN(kodNum) && kodNum > maxKod) maxKod = kodNum;
      });
      return maxKod > 0 ? String(maxKod + 1) : '';
  }

  const manuelMacEkle = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!manuelMacKodu || !manuelMacTarih || !manuelMacEv || !manuelMacMis) return; 
      setManuelMacEkleniyor(true);
      try {
          const { error } = await supabase.from('musabakalar').insert([{
              mac_kodu: manuelMacKodu, tarih: manuelMacTarih, saat: manuelMacSaat || null, saha: manuelMacSaha.toLocaleUpperCase('tr-TR'),
              kategori_adi: manuelMacLig.toLocaleUpperCase('tr-TR'), ev_sahibi: manuelMacEv.toLocaleUpperCase('tr-TR'),
              misafir_takim: manuelMacMis.toLocaleUpperCase('tr-TR'), komiser_id: null, mac_durumu: 'oynandi',
              olay_durumu: 'olaysiz', skor_girildi: false, tebellug_edildi: false, sehir: aktifAdmin.sehir
          }]);
          if (error) throw error;
          alert("✅ Ekstra maç işlendi."); setManuelMacEv(''); setManuelMacMis(''); setManuelMacSaha(''); setManuelMacSaat(''); setManuelMacKodu(String(parseInt(manuelMacKodu) + 1)); veriGetir(true); 
      } catch (err: any) { alert("Hata: " + err.message); }
      setManuelMacEkleniyor(false);
  }

  const mukerrerleriTemizle = async () => {
      if(!window.confirm("DİKKAT: Temizlik başlıyor! (Aynı maça atanan FARKLI komiserler SİLİNMEYECEK). Onaylıyor musunuz?")) return;
      setYukleniyor(true);
      try {
          const { data, error } = await supabase.from('musabakalar').select('id, mac_kodu, tarih, kategori_adi, ev_sahibi, misafir_takim, komiser_id').order('id', { ascending: true });
          if(error) throw error;
          const dnaMap = new Map(); const silinecekIdler: number[] = [];
          (data || []).forEach(m => {
              if(!m.ev_sahibi || !m.misafir_takim) return;
              const temizle = (str: any) => String(str || 'bos').replace(/\s+/g, '').toLocaleUpperCase('tr-TR');
              const anahtar = `${temizle(m.mac_kodu)}_${temizle(m.tarih)}_${temizle(m.kategori_adi)}_${temizle(m.ev_sahibi)}_${temizle(m.misafir_takim)}_${String(m.komiser_id || 'atanmamis')}`;
              
              if(dnaMap.has(anahtar)) silinecekIdler.push(m.id);
              else dnaMap.set(anahtar, m.id);
          });

          if(silinecekIdler.length === 0) alert("Sistemde hiç mükerrer maç bulunamadı.");
          else {
              const chunkSize = 200;
              for (let i = 0; i < silinecekIdler.length; i += chunkSize) {
                  const chunk = silinecekIdler.slice(i, i + chunkSize);
                  await supabase.from('musabakalar').delete().in('id', chunk);
              }
              alert(`✅ Başarılı! Toplam ${silinecekIdler.length} adet mükerrer temizlendi.`); veriGetir(false);
          }
      } catch(e:any) { alert("Hata: " + e.message); }
      setYukleniyor(false);
  }

  // 🔥 EXCEL GÜMRÜK SATIR GÜNCELLEME VE TOPLU ONAY FONKSİYONLARI 🔥
  const excelSatirNeviSec = (satirIndex: number, yeniSecilenKategori: string) => {
      const temizSecim = turkceBuyukHarf(yeniSecilenKategori || '').trim();
      setYuklenenExcelVerisi(prev => prev.map((satir, idx) => {
          if (idx !== satirIndex) return satir;
          if (!temizSecim) {
              return { ...satir, kategori_adi: '', gumruk_durumu: 'tanimsiz' };
          }
          return {
              ...satir,
              kategori_adi: temizSecim,
              gumruk_durumu: 'manuel_onaylandi',
              gumruk_aciklama: `Yönetici tarafından "${temizSecim}" olarak onaylandı.`
          };
      }));
  };

  const tumBelirsizleriTopluCoz = (tercih: 'yerel' | 'gelisim') => {
      setYuklenenExcelVerisi(prev => prev.map(satir => {
          if (satir.gumruk_durumu !== 'belirsiz_yas') return satir;
          const secilen = tercih === 'yerel' ? satir.secenek_yerel : satir.secenek_gelisim;
          return {
              ...satir,
              kategori_adi: secilen,
              gumruk_durumu: 'manuel_onaylandi',
              gumruk_aciklama: `Toplu işlemle "${secilen}" olarak onaylandı.`
          };
      }));
  };

  const processExcelFile = (file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
          try {
              const aktifSehirKodu = aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'izmir';
              const { plaka } = sehirBilgisiCoz(aktifSehirKodu);

              const data = new Uint8Array(event.target?.result as ArrayBuffer);
              const workbook = XLSX.read(data, { type: 'array' });
              const sheetName = workbook.SheetNames[0];
              const worksheet = workbook.Sheets[sheetName];
              const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
              if (jsonData.length === 0) { setExcelHata("Dosya boş."); return; }

              const islenmisVeri = jsonData.map((row: any) => {
                  const normRow: any = {};
                  Object.keys(row).forEach(k => { normRow[k.trim().toLocaleUpperCase('tr-TR')] = row[k]; });
                  
                  const dateKey = Object.keys(normRow).find(k => k.includes('TARİH') || k.includes('TARIH') || k.includes('DATE') || k.includes('GÜN'));
                  let islenmisTarih = dateKey ? normRow[dateKey] : '';
                  
                  if (typeof islenmisTarih === 'number') {
                      const excelDate = new Date(Math.round((islenmisTarih - 25569) * 86400 * 1000));
                      islenmisTarih = excelDate.toISOString().split('T')[0];
                  } else if (typeof islenmisTarih === 'string') {
                      islenmisTarih = islenmisTarih.trim();
                      if (islenmisTarih.includes('.')) {
                           const parts = islenmisTarih.split('.'); 
                           if(parts.length === 3) islenmisTarih = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                           else if(parts.length === 2) islenmisTarih = `${new Date().getFullYear()}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                      } else if (islenmisTarih.includes('/')) {
                           const parts = islenmisTarih.split('/'); 
                           if(parts.length === 3) islenmisTarih = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                           else if(parts.length === 2) islenmisTarih = `${new Date().getFullYear()}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                      }
                  }

                  const timeKey = Object.keys(normRow).find(k => k.includes('SAAT') || k.includes('TIME'));
                  let islenmisSaat = timeKey ? normRow[timeKey] : '';
                  if (typeof islenmisSaat === 'number') {
                      const totalSeconds = Math.round(islenmisSaat * 86400);
                      const h = Math.floor(totalSeconds / 3600); const m = Math.floor((totalSeconds % 3600) / 60);
                      islenmisSaat = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                  }

                  const komiserKey = Object.keys(normRow).find(k => k.includes('KOMİSER') || k.includes('KOMISER') || k.includes('KOM.') || k.includes('GÖREVLİ') || k.includes('TC') || k.includes('KİMLİK'));
                  const rawName = String(komiserKey ? normRow[komiserKey] : '').trim();
                  
                  const kodKey = Object.keys(normRow).find(k => k.includes('KOD') || k.includes('M.NO'));
                  const macKodu = String(kodKey ? normRow[kodKey] : '').trim();

                  const sahaKey = Object.keys(normRow).find(k => {
                      if (k === 'SAHA' || k === 'STAD' || k === 'STADYUM' || k === 'YER') return true;
                      if (k.includes('STAD')) return true;
                      if (k.includes('SAHA') && !k.includes('KOM') && !k.includes('GÖREV') && !k.includes('ATAMA')) return true;
                      return false;
                  });
                  const saha = turkceBuyukHarf(sahaKey ? normRow[sahaKey] : '').trim();

                  const ligKey = Object.keys(normRow).find(k => k.includes('LİG') || k.includes('LIG') || k.includes('KATEGOR') || k.includes('NEVİ') || k.includes('NEVI'));
                  const hamKategoriAdi = String(ligKey ? normRow[ligKey] : '').trim();

                  const evKey = Object.keys(normRow).find(k => k.includes('EV') || k.includes('SAHİBİ') || k.includes('1.TAKIM') || k.includes('TAKIM 1'));
                  const ev_sahibi = turkceBuyukHarf(evKey ? normRow[evKey] : '').trim();

                  const misKey = Object.keys(normRow).find(k => k.includes('MİSAFİR') || k.includes('MISAFIR') || k.includes('DEPLASMAN') || k.includes('2.TAKIM') || k.includes('TAKIM 2'));
                  const misafir_takim = turkceBuyukHarf(misKey ? normRow[misKey] : '').trim();

                  let finalKomiserId = rawName; 
                  if (/^\d{4,10}$/.test(rawName) && !rawName.startsWith(plaka)) {
                      finalKomiserId = plaka + rawName;
                  }
                  
                  let komiserGorunenAd = rawName || 'ATANMAMIŞ';
                  if (tumKomiserler.length > 0) {
                      const temizle = (isim: string) => isim.toLocaleUpperCase('tr-TR').replace(/\s+/g, ' ').trim();
                      const isimdenEslesen = rawName ? tumKomiserler.find(k => k.ad_soyad && temizle(k.ad_soyad) === temizle(rawName)) : null;
                      if (isimdenEslesen) {
                          finalKomiserId = String(isimdenEslesen.komiser_id);
                          komiserGorunenAd = isimdenEslesen.ad_soyad;
                      } else {
                          const sicildenEslesen = tumKomiserler.find(k => String(k.komiser_id) === String(finalKomiserId) || String(k.komiser_id) === String(rawName));
                          if (sicildenEslesen) {
                              finalKomiserId = String(sicildenEslesen.komiser_id);
                              komiserGorunenAd = sicildenEslesen.ad_soyad;
                          }
                      }
                  }

                  // 🔥 3 KATMANLI GÜMRÜK KONTROLÜ 🔥
                  const gumrukAnaliz = akilliLigGumrukMotoru(hamKategoriAdi, aktifSehirKodu);

                  return {
                      mac_kodu: macKodu, 
                      tarih: islenmisTarih,
                      saat: islenmisSaat, 
                      saha: saha,
                      ham_kategori_adi: gumrukAnaliz.hamDeger,
                      kategori_adi: gumrukAnaliz.kategori,
                      gumruk_durumu: gumrukAnaliz.durum,
                      secenek_yerel: gumrukAnaliz.secenekYerel || '',
                      secenek_gelisim: gumrukAnaliz.secenekGelisim || '',
                      gumruk_playoff: gumrukAnaliz.playOff,
                      gumruk_aciklama: gumrukAnaliz.aciklama,
                      ev_sahibi: ev_sahibi,
                      misafir_takim: misafir_takim,
                      komiser_id: finalKomiserId, 
                      raw_komiser_name: rawName,
                      komiser_gorunen_ad: komiserGorunenAd
                  };
              }).filter(m => {
                  const ev = m.ev_sahibi.trim().toLocaleUpperCase('tr-TR');
                  const misafir = m.misafir_takim.trim().toLocaleUpperCase('tr-TR');
                  return ev && misafir && ev !== 'BAY' && misafir !== 'BAY';
              });

              setYuklenenExcelVerisi(islenmisVeri);
              setExcelHata(null);
          } catch (error) {
              setExcelHata("Dosya okunamadı. Lütfen geçerli bir Excel (.xlsx / .xls) dosyası seçin.");
          }
      };
      reader.readAsArrayBuffer(file);
  }

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); }
  const onDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); }
  const onDrop = (e: React.DragEvent) => {
      e.preventDefault(); setIsDragging(false);
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          processExcelFile(e.dataTransfer.files[0]);
      }
  }

  const bulteniVeritabaninaKaydet = async () => {
      if (yuklenenExcelVerisi.length === 0) return;

      // ⛔ GÜMRÜK KİLİDİ: Tek bir Sarı veya Kırmızı Alarm kalmışsa veritabanına geçişe izin verme!
      const cozulemeyenSatirlar = yuklenenExcelVerisi.filter(
          m => !m.kategori_adi || m.gumruk_durumu === 'belirsiz_yas' || m.gumruk_durumu === 'tanimsiz'
      );
      if (cozulemeyenSatirlar.length > 0) {
          alert(`⛔ GÜMRÜK KİLİDİ AKTİF!\n\nBültende henüz lig nevisi netleşmemiş ${cozulemeyenSatirlar.length} adet müsabaka bulunuyor.\nLütfen yukarıdaki Sarı / Kırmızı alarm kutularından lig seçimlerini onaylayıp tekrar deneyin.`);
          return;
      }

      setExcelKaydediliyor(true);
      try {
          const kayitSehri = aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'izmir';
          const dbVerisi = yuklenenExcelVerisi.map(mac => ({
              mac_kodu: mac.mac_kodu,
              tarih: mac.tarih || null,
              saat: mac.saat || null,
              saha: mac.saha,
              kategori_adi: mac.kategori_adi,
              ev_sahibi: mac.ev_sahibi,
              misafir_takim: mac.misafir_takim,
              komiser_id: /^\d+$/.test(mac.komiser_id) ? mac.komiser_id : null,
              sehir: kayitSehri
          }));

          const { data: mevcutlar } = await supabase.from('musabakalar').select('mac_kodu, tarih, kategori_adi, ev_sahibi, misafir_takim, komiser_id');
          
          const mevcutAnahtarlar = new Set((mevcutlar || []).map(m => {
              const temizle = (str: any) => String(str || 'bos').replace(/\s+/g, '').toLocaleUpperCase('tr-TR');
              return `${temizle(m.mac_kodu)}_${temizle(m.tarih)}_${temizle(m.kategori_adi)}_${temizle(m.ev_sahibi)}_${temizle(m.misafir_takim)}_${String(m.komiser_id || 'atanmamis')}`;
          }));
          
          const eklenecekler = dbVerisi.filter(m => {
              const temizle = (str: any) => String(str || 'bos').replace(/\s+/g, '').toLocaleUpperCase('tr-TR');
              const anahtar = `${temizle(m.mac_kodu)}_${temizle(m.tarih)}_${temizle(m.kategori_adi)}_${temizle(m.ev_sahibi)}_${temizle(m.misafir_takim)}_${String(m.komiser_id || 'atanmamis')}`;
              return !mevcutAnahtarlar.has(anahtar);
          });

          if (eklenecekler.length === 0) {
              alert("Tüm maçlar zaten mevcut! (Çift kayıt önlendi).");
              setExcelModalAcik(false);
              setYuklenenExcelVerisi([]);
              setExcelKaydediliyor(false);
              return;
          }
          
          const { error } = await supabase.from('musabakalar').insert(eklenecekler);
          if (error) throw error;
          alert(`✅ Başarılı! ${eklenecekler.length} adet müsabaka resmi lig şablonlarıyla sisteme eklendi.`);
          setExcelModalAcik(false);
          setYuklenenExcelVerisi([]);
          veriGetir(false); 
      } catch (err: any) {
          alert("Hata: " + err.message);
      } finally {
          setExcelKaydediliyor(false);
      }
  }

  const toggleMac = (id: number) => { setAcikMacId(acikMacId === id ? null : id); }

  const sessizMacGuncelle = (macId: number, yeniVeriler: any) => {
      setHaftalikGruplar(prev => {
          const yeniGruplar = { ...prev };
          Object.keys(yeniGruplar).forEach(haftaNo => {
              yeniGruplar[Number(haftaNo)] = (yeniGruplar[Number(haftaNo)] || []).map(m => m.id === macId ? { ...m, ...yeniVeriler } : m);
          });
          return yeniGruplar;
      });
      setSezonlukMaclar(prev => prev.map(m => m.id === macId ? { ...m, ...yeniVeriler } : m));
  };

  const islemYapAta = async (macId: number) => {
      const kId = atamaSelects[macId];
      if (!kId) { alert("Komiser seçiniz!"); return; }
      try {
          const { error } = await supabase.from('musabakalar').update({ komiser_id: kId }).eq('id', macId);
          if (error) throw error;
          alert("✅ Atandı!"); sessizMacGuncelle(macId, { komiser_id: kId }); 
      } catch (err: any) { alert("Hata: " + err.message); }
  }

  const islemYapDevir = async (macId: number) => {
      if (!yeniKomiserId) return;
      if (window.confirm("Görevi devretmek istiyor musunuz?")) {
          try {
              const { error } = await supabase.from('musabakalar').update({ komiser_id: yeniKomiserId, tebellug_edildi: false }).eq('id', macId);
              if (error) throw error;
              alert("✅ Devredildi!"); setDegisimAcikMacId(null); setYeniKomiserId(''); sessizMacGuncelle(macId, { komiser_id: yeniKomiserId, tebellug_edildi: false }); 
          } catch (err: any) { alert("Hata: " + err.message); }
      }
  }

  const macIptalEt = async (macId: number) => {
      if (window.confirm("⛔ İptal etmek istediğinize emin misiniz?")) {
          try {
              const guncelVeri = { mac_durumu: 'iptal_edildi', olay_durumu: 'iptal', skor_girildi: true, tebellug_edildi: true, rapor_notu: 'Merkez İptali' };
              const { error } = await supabase.from('musabakalar').update(guncelVeri).eq('id', macId);
              if (error) throw error;
              alert("✅ İptal edildi."); sessizMacGuncelle(macId, guncelVeri); 
          } catch (err: any) { alert("Hata: " + err.message); }
      }
  }

  const tffTutanakIndir = (mac: any, prefix: string = 'tff') => {
      const katAdi = String(mac?.kategori_adi || '').toLocaleUpperCase('tr-TR');
      let raporTuru = raporTurunuBelirle(mac?.kategori_adi);
      if (katAdi.includes('KADIN') || katAdi.includes('KIZ') || katAdi.includes('PGL') || katAdi.includes('PROFESYONELLİĞE GEÇİŞ')) {
          raporTuru = 'gelisim';
      }

      // 🔥 AMATÖR RAPORLAR İÇİN TEK A4 SIĞDIRMA & TAŞARSA BİREBİR İKİZ ÇERÇEVELİ (SAYFA 1/2 - 2/2) MOTORU 🔥
      if (raporTuru === 'amator') {
          try {
              const safeDetay = parseDetay(mac?.tff_rapor_detaylari);
              const hakemModu = getHakemGosterimModu(mac?.kategori_adi);
              const komiserTamIsim = turkceBuyukHarf(komiserIsmiBul(mac?.komiser_id));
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
              if (hakemModu === 'uc_ve_gozlemci' || hakemModu === 'dort_ve_gozlemci') {
                  hakemSatirlari.push({ etiket: 'GÖZLEMCİ', deger: temizHakem(safeDetay?.gozlemci) || '-' });
              }
              if (hakemModu === 'dort_ve_gozlemci') {
                  hakemSatirlari.push({ etiket: '4.HAKEM', deger: temizHakem(safeDetay?.hakem_4) || '-' });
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

              const olayMetni = (safeDetay?.tff_not && String(safeDetay.tff_not).trim() !== '')
                  ? String(safeDetay.tff_not).trim()
                  : (mac?.rapor_notu && String(mac.rapor_notu).trim() !== ''
                      ? String(mac.rapor_notu).trim()
                      : 'Herhangi bir olay gerçekleşmedi.');

              const ekRaporlar = (Array.isArray(safeDetay?.ek_raporlar) ? safeDetay.ek_raporlar : []).map((ek: any) => ({
                  f1: ek?.foto_url_1 || ek?.foto_url || '',
                  f2: ek?.foto_url_2 || '',
                  text: String(ek?.text || '')
              }));

              const pdfData = {
                  logo: AMATOR_MERKEZ_LOGO,
                  sehir: turkceBuyukHarf(mac?.sehir || aktifAdmin?.sehir || 'İZMİR'),
                  macNo: formatMacKodu(mac?.mac_kodu),
                  stad: turkceBuyukHarf(mac?.saha || '-'),
                  kategori: turkceBuyukHarf(mac?.kategori_adi || '-'),
                  evSahibi: turkceBuyukHarf(mac?.ev_sahibi || '-'),
                  misafir: turkceBuyukHarf(mac?.misafir_takim || '-'),
                  evSkor: mac?.ev_sahibi_skor !== null && mac?.ev_sahibi_skor !== undefined ? String(mac.ev_sahibi_skor) : '-',
                  misSkor: mac?.misafir_skor !== null && mac?.misafir_skor !== undefined ? String(mac.misafir_skor) : '-',
                  tarih: guvenliTarih(mac?.tarih),
                  saat: guvenliSaat(mac?.saat),
                  hakemBaslik: hakemModu === 'tek_hakem' ? 'HAKEM BİLGİLERİ' : (hakemModu === 'uc_hakem' ? 'HAKEMLER' : 'HAKEMLER VE GÖZLEMCİ'),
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
                  olayMetni,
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
  .kutu-tablo .tam-cizgi-alt { border-bottom: 1px solid #000 !important; }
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
    var kalan = String(D.olayMetni || '').trim() || 'Herhangi bir olay gerçekleşmedi.';
    kutu1.textContent = kalan;

    // 1 sayfaya tam sığıyorsa hiç bölme!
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

    // Fotoğraflı Ek Raporlar varsa her birini aynı A4 çerçevesiyle ekle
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

    // Toplam sayfa sayısı 2 veya daha fazlaysa tüm sayfalara SAYFA 1 / 2, SAYFA 2 / 2 damgası bas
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
              alert("PDF/Yazdır ekranı hazırlanırken bir sorun oluştu.");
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
          clone.querySelectorAll('style').forEach((s) => s.remove());
          clone.querySelectorAll('.tff-no-print').forEach((el) => el.remove());

          clone.className = '';
          clone.style.display = 'block';
          clone.style.background = '#ffffff';
          clone.style.padding = '0';
          clone.style.margin = '0';
          clone.style.border = 'none';
          clone.style.width = '100%';

          clone.querySelectorAll('.print-page, .bolunmez').forEach((pageEl: any) => {
              pageEl.classList.remove('flex', 'flex-col', 'bolunmez', 'h-[1100px]', 'overflow-hidden');
              pageEl.style.display = 'block';
              pageEl.style.height = 'auto';
              pageEl.style.maxHeight = 'none';
              pageEl.style.overflow = 'visible';
          });

          const origInputs = element.querySelectorAll('input');
          const cloneInputs = clone.querySelectorAll('input');
          cloneInputs.forEach((inp, idx) => {
              const origInp = origInputs[idx] as HTMLInputElement;
              const span = document.createElement('span');
              span.className = inp.className;
              span.style.display = 'block';
              span.textContent = origInp?.value || inp.getAttribute('value') || '';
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
                  <title>TFF_Raporu_${mac.ev_sahibi}_vs_${mac.misafir_takim}</title>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=794, initial-scale=1">
                  <script src="https://cdn.tailwindcss.com"></script>
                  <style>
                      @page { margin: 8mm; size: A4 portrait; }
                      html, body {
                          -webkit-print-color-adjust: exact !important;
                          print-color-adjust: exact !important;
                          background-color: #ffffff !important;
                          margin: 0 !important;
                          padding: 0 !important;
                      }
                      .tff-no-print { display: none !important; }
                      .print-page {
                          display: block !important;
                          width: 100% !important;
                          padding: 6mm !important;
                          border: 2px solid #000000 !important;
                          background: #ffffff !important;
                          box-sizing: border-box !important;
                          page-break-after: always !important;
                          break-after: page !important;
                      }
                      .print-page:last-of-type { page-break-after: auto !important; break-after: auto !important; }
                  </style>
              </head>
              <body>
                  <div style="width: 100%; max-width: 780px; margin: 0 auto; background: white;">
                      ${clone.outerHTML}
                  </div>
                  <script>
                      window.onload = function() {
                          setTimeout(function() { window.print(); window.close(); }, 800);
                      };
                  </script>
              </body>
              </html>
          `);
          doc.close();
      } catch (err) {
          alert("PDF/Yazdır ekranı hazırlanırken bir sorun oluştu.");
      }
  }
  const renderTffRaporu = (mac: any, prefix: string) => {
      let safeRaporDetay = mac.tff_rapor_detaylari || {};
      if (typeof safeRaporDetay === 'string') { try { safeRaporDetay = JSON.parse(safeRaporDetay); } catch(e) { safeRaporDetay = {}; } }
      
      const katAdi = String(mac.kategori_adi || '').toLocaleUpperCase('tr-TR');
      
      // ZEKA MOTORU: Kadın ve PGL liglerini 7 Sayfalık Elit Şablona dahil eder
      let raporTuru = raporTurunuBelirle(mac.kategori_adi);
      if (katAdi.includes('KADIN') || katAdi.includes('KIZ') || katAdi.includes('PGL') || katAdi.includes('PROFESYONELLİĞE GEÇİŞ')) {
          raporTuru = 'gelisim'; 
      }

      // DİNAMİK BAŞLIK VE LOGO MOTORU
      let ustBaslik = "GELİŞİM LİGLERİ";
      let sagLogo = "/gelisim-logo.png"; // Public klasöründen okur

      if (katAdi.includes('KADIN') || katAdi.includes('KIZ')) {
          ustBaslik = "KADIN LİGLERİ";
          sagLogo = "/kadin-logo.png";
      } else if (katAdi.includes('PGL') || katAdi.includes('PROFESYONELLİĞE GEÇİŞ')) {
          ustBaslik = "PROFESYONELLİĞE GEÇİŞ LİGİ";
          sagLogo = "/pgl-logo.png";
      }

      const komiserTamIsim = komiserIsmiBul(mac.komiser_id);
      const komiserIlkIsim = typeof komiserTamIsim === 'string' ? komiserTamIsim.split(' ')[0] : 'KOMİSER';
      const ihracEvListesi = (Array.isArray(safeRaporDetay.ihrac_ev) ? safeRaporDetay.ihrac_ev : []).filter(
          (x: any) => x?.forma || x?.isim || x?.lisans
      );
      const ihracMisListesi = (Array.isArray(safeRaporDetay.ihrac_mis) ? safeRaporDetay.ihrac_mis : []).filter(
          (x: any) => x?.forma || x?.isim || x?.lisans
      );
      const ekRaporlarListesi = Array.isArray(safeRaporDetay.ek_raporlar) ? safeRaporDetay.ek_raporlar : [];
      const maxSatir = Math.max(ihracEvListesi.length, ihracMisListesi.length, 2);

      const raporTarihi = safeRaporDetay.islem_saati ? new Date(safeRaporDetay.islem_saati).toLocaleDateString('tr-TR') : new Date().toLocaleDateString('tr-TR');
      const gelisimPrintFotolar = safeRaporDetay.gelisim_fotolar || {};
      
      const hakemModu = getHakemGosterimModu(mac.kategori_adi);

      // A4 SAYFA TASARIMI İÇİN YARDIMCI BİLEŞENLER
      const RenderA4Header = () => {
          const katAdi = String(mac?.kategori_adi || '').toLocaleUpperCase('tr-TR');
          let ustBaslik = "GELİŞİM LİGLERİ";
          let sagLogo = "/gelisim-logo.png"; 

          if (katAdi.includes('KADIN') || katAdi.includes('KIZ')) {
              // Kadınlar Ligi Akıllı Logo ve Başlık Seçici (Admin)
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
          // Admin panelinden de PGL tamamen imha edildi!

          return (
              <div className="flex items-center justify-between mb-4 pb-2 shrink-0">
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

      // isEk (Ek Belge) kuralı çalışırsa skorları atar, başlıkları birbirine yaklaştırıp küçültür
      const RenderA4MatchInfo = ({ isEk = false }: { isEk?: boolean }) => (
          <>
              <div className={`border border-black font-bold ${isEk ? 'mb-2 text-[10px]' : 'mb-4 text-xs'} shrink-0`}>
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
                  <div className="border-2 border-black text-xs font-bold mb-6 shrink-0">
                      <div className="grid grid-cols-6 border-b border-black">
                          <div className="col-span-5 border-r border-black p-2 flex gap-2 items-center"><span className="w-40 text-slate-600">EV SAHİBİ TAKIM ADI</span> <span className="text-sm uppercase">{turkceBuyukHarf(mac.ev_sahibi)}</span></div>
                          <div className="col-span-1 grid grid-cols-2 bg-slate-100"><div className="flex items-center justify-center border-r border-slate-300 text-[10px] text-slate-600 font-bold">SKOR</div><div className="flex items-center justify-center text-xl font-black">{mac.ev_sahibi_skor !== null ? mac.ev_sahibi_skor : '-'}</div></div>
                      </div>
                      <div className="grid grid-cols-6">
                          <div className="col-span-5 border-r border-black p-2 flex gap-2 items-center"><span className="w-40 text-slate-600">MİSAFİR TAKIM ADI</span> <span className="text-sm uppercase">{turkceBuyukHarf(mac.misafir_takim)}</span></div>
                          <div className="col-span-1 grid grid-cols-2 bg-slate-100"><div className="flex items-center justify-center border-r border-slate-300 text-[10px] text-slate-600 font-bold">SKOR</div><div className="flex items-center justify-center text-xl font-black">{mac.misafir_skor !== null ? mac.misafir_skor : '-'}</div></div>
                      </div>
                  </div>
              ) : (
                  <div className="border border-black text-[10px] md:text-xs font-bold mb-4 flex bg-slate-50 shrink-0">
                      <div className="w-1/2 p-1.5 border-r border-black flex gap-2 items-center justify-center"><span className="text-slate-600">EV SAHİBİ:</span> <span className="uppercase truncate font-black">{turkceBuyukHarf(mac.ev_sahibi)}</span></div>
                      <div className="w-1/2 p-1.5 flex gap-2 items-center justify-center"><span className="text-slate-600">MİSAFİR:</span> <span className="uppercase truncate font-black">{turkceBuyukHarf(mac.misafir_takim)}</span></div>
                  </div>
              )}
          </>
      );

      const RenderA4Footer = () => (
          <div className="mt-auto pt-4 flex justify-end items-end shrink-0 border-t border-black">
              <div className="text-center w-48">
                  <div className="h-10 mb-1"></div>
                  <div className="text-sm font-black uppercase">{komiserTamIsim}</div>
                  <div className="text-[10px] font-bold mt-1">SAHA KOMİSERİ</div>
              </div>
          </div>
      );

      const RenderTamSayfaResim = ({ url, baslik }: { url: string, baslik: string }) => (
          <div className="flex flex-col h-full mb-4">
              <h3 className="text-center font-black text-lg tracking-widest uppercase mb-4 py-2 bg-slate-100 border border-slate-300 rounded">{baslik}</h3>
              <div className="flex-1 border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-2 min-h-[400px]">
                  <img src={url} crossOrigin="anonymous" alt={baslik} className="max-w-full max-h-[700px] object-contain shadow-sm" />
              </div>
          </div>
      );

      return (
          <div id={`${prefix}-form-${mac.id}`} className="min-w-[680px] max-w-[790px] w-full bg-white p-4 md:p-6 border-2 border-black print:border-0 print:p-0 relative font-sans text-black shadow-sm mx-auto block space-y-6 mobile-zoom">
              <style dangerouslySetInnerHTML={{__html: `
                  @media screen {
                      .print-page {
                          width: 100% !important;
                          height: auto !important;
                          min-height: 0 !important;
                          padding: 20px !important;
                          border: 3px double #334155 !important;
                          background: #ffffff !important;
                          margin: 0 auto !important;
                          box-sizing: border-box !important;
                          display: block !important;
                      }
                  }
                  @media (max-width: 768px) {
                      .mobile-zoom { zoom: 0.48; }
                  }
                  .ruled-textarea { background-image: repeating-linear-gradient(transparent, transparent 23px, #cbd5e1 24px); line-height: 24px; background-attachment: local; border: 1px solid #94a3b8; }
                  .clean-input { border-bottom: 1px solid black; background: transparent; outline: none; padding: 0 4px; }
              `}} />

              {/* AMATÖR RAPOR (TEK SAYFA) */}
              {raporTuru === 'amator' && (
              <div className="print-page relative">
                  <div className="flex flex-col items-center mb-6 border-b-[3px] border-double border-red-600 pb-4 relative">
                      <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF Merkez" className="h-16 w-auto mb-2 drop-shadow-md" />
                      <div className="text-[10px] font-black tracking-widest text-[#E30A17] mb-1">TFF</div>
                      <h2 className="font-extrabold text-xl md:text-2xl uppercase tracking-widest mt-1 text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                      <h3 className="font-bold text-lg md:text-xl uppercase mt-1 text-black">SAHA KOMİSERİ RAPORU</h3>
                  </div>
                  <div className="grid grid-cols-2 gap-0 border border-black mb-6 text-black shrink-0">
                      <div className="border-r border-black p-2 flex flex-col justify-center border-b border-dashed"><div className="flex items-center gap-2"><span className="text-[10px] font-bold">MÜSABAKANIN YAPILDIĞI YER:</span> <span className="font-black text-xl tracking-wider">{turkceBuyukHarf(mac?.sehir || aktifAdmin?.sehir || 'İZMİR')}</span></div></div>
                      <div className="p-2 border-b border-dashed border-black"><div className="flex justify-between items-center"><span className="text-[10px] font-bold">MÜSABAKA NO:</span> <span className="font-bold text-sm uppercase text-black">{formatMacKodu(mac?.mac_kodu)}</span></div></div>
                      <div className="p-2 border-r border-b border-dashed border-black bg-slate-100/50 text-center font-bold text-xs">KARŞILAŞAN KULÜPLER</div>
                      <div className="p-2 border-b border-dashed border-black"><div className="flex justify-between items-center"><span className="text-[10px] font-bold">STAD ADI:</span> <span className="font-bold text-xs uppercase text-right truncate w-3/4 text-black">{mac?.saha || '-'}</span></div></div>
                      <div className="grid grid-cols-4 border-b border-dashed border-black border-r border-l-0">
                          <div className="col-span-3 p-2 flex flex-col justify-center border-r border-dashed border-black"><div className="flex gap-2"><span className="text-[10px] font-bold w-12">EV SAHİBİ:</span> <span className="font-bold text-xs uppercase truncate text-black">{mac?.ev_sahibi || '-'}</span></div></div>
                          <div className="col-span-1 p-2 flex flex-col items-center justify-center bg-slate-100/30 border-r-0"><span className="text-[10px] font-bold mb-1">SKOR</span><span className="font-black text-lg text-black">{mac.ev_sahibi_skor !== null ? mac.ev_sahibi_skor : '-'}</span></div>
                      </div>
                      <div className="p-2 border-b border-dashed border-black flex justify-between items-center"><span className="text-[10px] font-bold w-12">KATEGORİ:</span> <span className="font-bold text-[10px] text-right truncate w-2/3 text-black">{mac?.kategori_adi || '-'}</span></div>
                      <div className="grid grid-cols-4 border-b border-black border-r border-l-0">
                          <div className="col-span-3 p-2 flex flex-col justify-center border-r border-dashed border-black"><div className="flex gap-2"><span className="text-[10px] font-bold w-12">MİSAFİR:</span> <span className="font-bold text-xs uppercase truncate text-black">{mac?.misafir_takim || '-'}</span></div></div>
                          <div className="col-span-1 p-2 flex flex-col items-center justify-center bg-slate-100/30 border-r-0"><span className="font-black text-lg text-black">{mac.misafir_skor !== null ? mac.misafir_skor : '-'}</span></div>
                      </div>
                      <div className="flex flex-col border-b border-black">
                          <div className="p-2 flex justify-between items-center border-b border-dashed border-black"><span className="text-[10px] font-bold">TARİH:</span> <span className="font-bold text-xs text-black">{guvenliTarih(mac?.tarih)}</span></div>
                          <div className="p-2 flex justify-between items-center"><span className="text-[10px] font-bold">SAAT:</span> <span className="font-bold text-xs text-black">{guvenliSaat(mac?.saat)}</span></div>
                      </div>
                  </div>
                  <div className="grid grid-cols-2 gap-0 border border-black mb-6 text-black shrink-0">
                      <div className="bg-slate-100/50 p-1.5 border-r border-b border-dashed border-black text-center text-[11px] font-bold">HAKEM BİLGİLERİ</div>
                      <div className="bg-slate-100/50 p-1.5 border-b border-dashed border-black text-center text-[11px] font-bold">MÜSABAKADA GÖREVLİ PERSONELLER</div>
                      <div className="border-r border-black flex flex-col">
                          <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-20">HAKEM</span> <input readOnly type="text" value={safeRaporDetay?.hakem || ''} className="w-full text-xs outline-none bg-transparent font-black uppercase ml-2 pointer-events-none" /></div>
                          
                          {hakemModu !== 'tek_hakem' && (
                              <>
                                  <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-20">1.YRD.HAKEM</span> <input readOnly type="text" value={safeRaporDetay?.y_hakem_1 || ''} className="w-full text-xs outline-none bg-transparent font-black uppercase ml-2 pointer-events-none" /></div>
                                  <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-20">2.YRD.HAKEM</span> <input readOnly type="text" value={safeRaporDetay?.y_hakem_2 || ''} className="w-full text-xs outline-none bg-transparent font-black uppercase ml-2 pointer-events-none" /></div>
                              </>
                          )}
                          
                          {(hakemModu === 'uc_ve_gozlemci' || hakemModu === 'dort_ve_gozlemci') && (
                              <div className="flex p-1.5 items-center justify-between border-b border-dashed border-black"><span className="text-[10px] font-bold w-20">GÖZLEMCİ</span> <input readOnly type="text" value={safeRaporDetay?.gozlemci || ''} className="w-full text-xs outline-none bg-transparent font-black uppercase ml-2 pointer-events-none" /></div>
                          )}
                          
                          {hakemModu === 'dort_ve_gozlemci' && (
                              <div className="flex p-1.5 items-center justify-between"><span className="text-[10px] font-bold w-20">4.HAKEM</span> <input readOnly type="text" value={safeRaporDetay?.hakem_4 || ''} className="w-full text-xs outline-none bg-transparent font-black uppercase ml-2 pointer-events-none" /></div>
                          )}
                      </div>
                      <div className="flex flex-col">
                          <div className="flex border-b border-dashed border-black p-1.5 items-center justify-between h-1/2">
                              <span className="text-[10px] font-bold w-24">SAĞLIK MEMURU</span> 
                              <span className="w-full text-xs font-black uppercase ml-2 text-center inline-block">{safeRaporDetay?.saglik === 'var' || safeRaporDetay?.saglik_adi === 'VAR' ? 'VAR' : (safeRaporDetay?.saglik === 'yok' || safeRaporDetay?.saglik_adi === 'YOK' ? 'YOK' : '')}</span>
                          </div>
                          <div className="flex p-1.5 items-center justify-between h-1/2">
                              <span className="text-[10px] font-bold w-24">GÜVENLİK</span> 
                              <span className="w-full text-xs font-black uppercase ml-2 text-center inline-block">{safeRaporDetay?.guvenlik === 'var' || safeRaporDetay?.guvenlik_amiri === 'VAR' ? 'VAR' : (safeRaporDetay?.guvenlik === 'yok' || safeRaporDetay?.guvenlik_amiri === 'YOK' ? 'YOK' : '')}</span>
                          </div>
                      </div>
                  </div>
                  <h3 className="text-center font-black tracking-widest text-sm mb-2 border-b-2 border-black w-32 mx-auto pb-1 text-black shrink-0 tablo-koru">İ H R A Ç L A R</h3>
                  <div className="border border-black mb-5 text-black shrink-0 tablo-koru">
                      <div className="grid grid-cols-2 text-center text-xs font-bold border-b border-black">
                          <div className="p-1.5 border-r border-black bg-slate-100/50">EV SAHİBİ KULÜP</div><div className="p-1.5 bg-slate-100/50">MİSAFİR KULÜP</div>
                      </div>
                      <div className="grid grid-cols-2 text-center text-[9px] font-bold border-b border-black bg-slate-50">
                          <div className="grid grid-cols-12 border-r border-black"><div className="col-span-3 p-1 border-r border-dashed border-black">FORMA / GÖREV</div><div className="col-span-6 p-1 border-r border-dashed border-black">ADI SOYADI</div><div className="col-span-3 p-1">LİSANS NO</div></div>
                          <div className="grid grid-cols-12"><div className="col-span-3 p-1 border-r border-dashed border-black">FORMA / GÖREV</div><div className="col-span-6 p-1 border-r border-dashed border-black">ADI SOYADI</div><div className="col-span-3 p-1">LİSANS NO</div></div>
                      </div>
                      {Array.from({ length: maxSatir }).map((_, idx) => {
                          const evForma = String(ihracEvListesi[idx]?.forma || '');
                          const misForma = String(ihracMisListesi[idx]?.forma || '');
                          return (
                              <div key={`ihrac-${idx}`} className="grid grid-cols-2 text-center text-[11px] border-b border-dashed border-black last:border-b-0 min-h-[26px]">
                                  <div className="grid grid-cols-12 border-r border-black items-center">
                                      <div className={`col-span-3 p-1 border-r border-dashed border-black font-black leading-tight break-words ${evForma.length > 3 ? 'text-[8.5px]' : 'text-[11px]'}`}>{evForma}</div>
                                      <div className="col-span-6 p-1 border-r border-dashed border-black font-bold text-left px-1.5 uppercase leading-tight break-words">{ihracEvListesi[idx]?.isim || ''}</div>
                                      <div className="col-span-3 p-1 font-bold text-[10px] break-all">{ihracEvListesi[idx]?.lisans || ''}</div>
                                  </div>
                                  <div className="grid grid-cols-12 items-center">
                                      <div className={`col-span-3 p-1 border-r border-dashed border-black font-black leading-tight break-words ${misForma.length > 3 ? 'text-[8.5px]' : 'text-[11px]'}`}>{misForma}</div>
                                      <div className="col-span-6 p-1 border-r border-dashed border-black font-bold text-left px-1.5 uppercase leading-tight break-words">{ihracMisListesi[idx]?.isim || ''}</div>
                                      <div className="col-span-3 p-1 font-bold text-[10px] break-all">{ihracMisListesi[idx]?.lisans || ''}</div>
                                  </div>
                              </div>
                          );
                      })}
                  </div>
                  <div className="block text-black mb-6">
                      <h3 className="font-bold text-xs text-center border-b border-black pb-1 mb-2 uppercase tracking-wide">SEYİRCİ TAŞKINLIKLARI, YÖNETİCİ VE FUTBOLCULARIN HAREKET VE TUTUMLARI</h3>
                      <div className="olay-akis-metni w-full font-serif text-[13px] leading-relaxed border border-slate-400 p-3 rounded whitespace-pre-wrap break-words min-h-[150px]">
                          {safeRaporDetay?.tff_not || mac.rapor_notu || 'Herhangi bir olay gerçekleşmedi.'}
                      </div>
                  </div>
                  <div className="mt-6 pt-4 border-t border-black flex justify-between items-end text-black imza-koru">
                      <div className="text-xs font-bold">Rapor düzenlenme tarihi: <span className="ml-2 border-b border-dotted border-black px-2 pb-0.5">{raporTarihi}</span></div>
                      <div className="text-center w-48">
                          <div className="font-serif text-xl text-slate-800 italic opacity-80 mb-0.5" style={{ fontFamily: "'Brush Script MT', cursive" }}>{komiserIlkIsim}</div>
                          <div className="text-sm font-black uppercase border-b border-black pb-0.5">{komiserTamIsim}</div>
                          <div className="text-[10px] font-bold mt-1">SAHA KOMİSERİ</div>
                      </div>
                  </div>
              </div>
              )}

              {/* DİNAMİK ELİT RAPOR (SAYFA 1) */}
              {raporTuru === 'gelisim' && (
              <div className="print-page flex flex-col relative">
                  <RenderA4Header />
                  <RenderA4MatchInfo />

                  <h3 className="font-bold text-sm mb-1 uppercase shrink-0">GÖREVLİLER</h3>
                  <div className="border border-black text-xs font-bold mb-4 shrink-0">
                      {/* 1. BAŞLIK */}
                              <div className="flex border-b border-black bg-slate-100"><div className="w-1/3 border-r border-black p-1.5">GÖREVİ</div><div className="w-2/3 p-1.5">ADI SOYADI</div></div>

                              {/* 2. ANA HAKEM */}
                              <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">HAKEM</div><div className="w-2/3 p-1.5"><input readOnly type="text" value={safeRaporDetay?.hakem || ""} className="w-full outline-none bg-transparent text-slate-800 font-black block" /></div></div>

                              {/* 3. YARDIMCI HAKEMLER */}
                              {String(hakemModu) !== 'tek_hakem' && (
                                  <>
                                      <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">YARDIMCI HAKEM 1</div><div className="w-2/3 p-1.5"><input readOnly type="text" value={safeRaporDetay?.y_hakem_1 || ""} className="w-full outline-none bg-transparent text-slate-800 font-black block" /></div></div>
                                      <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">YARDIMCI HAKEM 2</div><div className="w-2/3 p-1.5"><input readOnly type="text" value={safeRaporDetay?.y_hakem_2 || ""} className="w-full outline-none bg-transparent text-slate-800 font-black block" /></div></div>
                                  </>
                              )}

                              {/* 4. 4.HAKEM */}
                              {(String(hakemModu) === 'dort_ve_gozlemci' || String(hakemModu) === 'dort_kutu') && (
                                  <div className="flex border-b border-black"><div className="w-1/3 border-r border-black p-1.5">4.HAKEM</div><div className="w-2/3 p-1.5"><input readOnly type="text" value={safeRaporDetay?.hakem_4 || ""} className="w-full outline-none bg-transparent text-slate-800 font-black block" /></div></div>
                              )}

                              {/* 5. GÖZLEMCİ */}
                              {(String(hakemModu) === 'dort_ve_gozlemci' || String(hakemModu) === 'uc_ve_gozlemci') && (
                                  <div className="flex"><div className="w-1/3 border-r border-black p-1.5">GÖZLEMCİ</div><div className="w-2/3 p-1.5"><input readOnly type="text" value={safeRaporDetay?.gozlemci || ""} className="w-full outline-none bg-transparent text-slate-800 font-black block" /></div></div>
                              )}
                                                                  
                  </div>

                  <div className="border border-black text-xs font-bold mb-4 shrink-0 w-3/4">
                      <div className="flex border-b border-black">
                          <div className="w-1/2 border-r border-black p-1.5 bg-slate-50">GÜVENLİK GÖREVLİSİ (VAR MI?)</div>
                          <div className="w-1/2 flex items-center justify-center p-1 gap-4">
                              <span className="w-full text-xs font-black uppercase ml-2 text-center inline-block">{safeRaporDetay?.guvenlik === 'var' ? 'VAR' : (safeRaporDetay?.guvenlik === 'yok' ? 'YOK' : '')}</span>
                          </div>
                      </div>
                      {safeRaporDetay?.guvenlik === 'var' && (
                          <>
                              <div className="flex border-b border-black bg-blue-50/30">
                                  <div className="w-1/2 border-r border-black p-1.5 text-[10px] text-blue-900">↳ GÜVENLİK AMİRİ ADI SOYADI</div>
                                  <div className="w-1/2 p-1.5"><span className="w-full text-xs font-black uppercase text-left inline-block">{temizHakem(safeRaporDetay?.guvenlik_amiri)}</span></div>
                              </div>
                              <div className="flex border-b border-black bg-blue-50/30">
                                  <div className="w-1/2 border-r border-black p-1.5 text-[10px] text-blue-900">↳ GÜVENLİK AMİRİ TELEFON</div>
                                  <div className="w-1/2 p-1.5"><span className="w-full text-xs font-black uppercase text-left inline-block">{temizHakem(safeRaporDetay?.guvenlik_telefon)}</span></div>
                              </div>
                          </>
                      )}

                      <div className="flex border-b border-black">
                          <div className="w-1/2 border-r border-black p-1.5 bg-slate-50">SAĞLIK MEMURU (VAR MI?)</div>
                          <div className="w-1/2 flex items-center justify-center p-1 gap-4">
                              <span className="w-full text-xs font-black uppercase ml-2 text-center inline-block">{safeRaporDetay?.saglik === 'var' ? 'VAR' : (safeRaporDetay?.saglik === 'yok' ? 'YOK' : '')}</span>
                          </div>
                      </div>
                      {safeRaporDetay?.saglik === 'var' && (
                          <>
                              <div className="flex border-b border-black bg-blue-50/30">
                                  <div className="w-1/2 border-r border-black p-1.5 text-[10px] text-blue-900">↳ SAĞLIK MEMURU ADI SOYADI</div>
                                  <div className="w-1/2 p-1.5"><span className="w-full text-xs font-black uppercase text-left inline-block">{temizHakem(safeRaporDetay?.saglik_adi)}</span></div>
                              </div>
                              <div className="flex bg-blue-50/30">
                                  <div className="w-1/2 border-r border-black p-1.5 text-[10px] text-blue-900">↳ SAĞLIK MEMURU TELEFON</div>
                                  <div className="w-1/2 p-1.5"><span className="w-full text-xs font-black uppercase text-left inline-block">{temizHakem(safeRaporDetay?.saglik_telefon)}</span></div>
                              </div>
                          </>
                      )}
                  </div>

                  <div className="bg-slate-100 p-1 font-black text-xs mb-1 shrink-0 border border-slate-300">I) ORGANİZASYON :</div>
                  <div className="text-[10px] font-medium shrink-0">
                      <p className="mb-1 font-bold">(a) Saha Komiserinin oyun alanına gidişi ve oyun alanını kontrolü</p>
                      {gelisimOrganizasyon.map((soru: any) => (<div key={soru.id} className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4">{soru.text}</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.[soru.id]} /></div></div>))}
                      <p className="mt-2 mb-1 font-bold">(b) Müsabaka sonu değerlendirmesi</p>
                  </div>
                  
                  <div className="w-full flex-1 min-h-[20px] pb-1 border-b border-dashed border-slate-300 text-[10px]">
                      {safeRaporDetay?.gelisim_sorular?.degerlendirme || ''}
                  </div>
              </div>
              )}

              {/* DİNAMİK ELİT RAPOR (SAYFA 2) */}
              {raporTuru === 'gelisim' && (
              <div className="print-page flex flex-col relative">
                  
                  <div className="bg-slate-100 p-1 font-black text-xs mb-1 shrink-0 border border-slate-300">II) TEKNİK HUSUSLAR :</div>
                  <div className="mb-2 text-[10px] font-medium space-y-0.5 shrink-0">
                      <p className="mb-1 font-bold">a) Aşağıdaki tesis / malzemeler standarlara uygun mudur? (dk. - 60'da kontrol edilecektir )</p>
                      {gelisimTeknik.map((soru: any) => (<div key={soru.id} className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4">{soru.text}</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.[soru.id]} /></div></div>))}
                      <div className="mt-2 space-y-1">
                          <div className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4 font-bold">b) Her iki kulüp Müsabaka isim listelerinin, kulüp lisansları ile akreditasyon listelerinin kontrolleri yapılarak hakemlere teslimi denetlendi mi?</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.isim_listeleri} /></div></div>
                          <div className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4 font-bold">c) Takımlar koyu ve açık renk forma setlerini getirdi mi?</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.forma_setleri} /></div></div>
                          <div className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4 font-bold">d) Stadyum WC'leri hijyenik mi? Temizliği yapılmış mı?</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.wc_hijyen} /></div></div>
                      </div>
                  </div>

                  <div className="bg-slate-100 p-1 font-black text-xs mb-1 shrink-0 border border-slate-300">III) GÜVENLİK KONULARI :</div>
                  <div className="mb-2 text-[10px] font-medium space-y-1 shrink-0">
                      <div className="flex items-center gap-2 border-b border-dotted border-slate-400 pb-1"><span className="font-bold whitespace-nowrap">a) Misafir takım geliş ve gidişleri nasıl sağlandı ?</span><span className="flex-1 text-[10px] inline-block">{safeRaporDetay?.gelisim_sorular?.misafir_gelis_gidis || ''}</span></div>
                      <div className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4 font-bold">b) Her iki takım yöneticilerine soyunma odalarına ve koridorlara girebilecek kişiler konusundaki kısıtlamaları ve akreditasyon kartı mecburiyeti hatırlatıldı mı ?</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.soyunma_odasi_kisitlama} /></div></div>
                      <div className="flex justify-between items-center border-b border-dotted border-slate-400 py-0.5"><span className="text-[10px] w-3/4 font-bold">c) Misafir takım yöneticileri için tribünde uygun yer ayrıldı mı ?</span><div className="flex gap-4 w-1/4 justify-end pr-2"><EvetHayirBox val={safeRaporDetay?.gelisim_sorular?.misafir_tribun_yer} /></div></div>
                      <div className="flex items-center gap-2 border-b border-dotted border-slate-400 py-1"><span className="font-bold">d) Müsabakada görevli Resmi Güvenlik sayısı :</span><span className="font-bold w-12 text-center inline-block">{safeRaporDetay?.gelisim_sorular?.guvenlik_sayisi || '-'}</span><span>Kişi</span></div>
                  </div>

                  <div className="bg-slate-100 p-1 font-black text-xs mb-1 shrink-0 border border-slate-300">IV) İŞLETİMSEL EKSİKLİK :</div>
                  <div className="mb-2 text-[10px] font-medium space-y-0.5 shrink-0">
                      <p className="font-bold">Sahadaki eksikliklerin tespit edilerek yazılması;</p>
                      <div className="flex items-center gap-2"><span className="font-black">1-</span><span className="flex-1 pb-0.5">{safeRaporDetay?.gelisim_sorular?.isletimsel_1 || ''}</span></div>
                      <div className="flex items-center gap-2"><span className="font-black">2-</span><span className="flex-1 pb-0.5">{safeRaporDetay?.gelisim_sorular?.isletimsel_2 || ''}</span></div>
                      <div className="flex items-center gap-2"><span className="font-black">3-</span><span className="flex-1 pb-0.5">{safeRaporDetay?.gelisim_sorular?.isletimsel_3 || ''}</span></div>
                  </div>

                  <div className="bg-slate-100 p-1 font-black text-xs mb-1 shrink-0 border border-slate-300">OLUMLU BULUNMAYAN DİĞER HUSUSLAR :</div>
                  <div className="w-full border-b border-slate-300 mb-2 px-1 text-[10px] whitespace-pre-wrap min-h-[20px] shrink-0">
    {safeRaporDetay?.gelisim_sorular?.olumsuz_diger || ''}
</div>

                  <div className="flex-1 flex flex-col min-h-[60px]">
                      <h3 className="font-black text-xs uppercase mb-1 bg-slate-100 p-1 border border-slate-300">MÜSABAKA ÖNCESİ, DEVAMI VE BİTİMİNDEKİ OLAYLAR:</h3>
                      <p className="text-[9px] mb-1 font-bold text-slate-500">(Yönetici,Teknik Adamlar,Futbolcular,Kulüp görevlileri vb.kişilerin eylemleri ayrı ayrı detaylı bir şekilde yazılacaktır.)</p>
                      <div className="w-full flex-1 p-1 text-[11px] font-serif leading-normal whitespace-pre-wrap min-h-[60px]">
    {safeRaporDetay?.tff_not || mac.rapor_notu || 'Herhangi bir olay gerçekleşmedi.'}
</div>
                  </div>

                  <RenderA4Footer />
              </div>
              )}

              {/* EK RAPORLAR EKRANI */}
              {ekRaporlarListesi.map((ekRapor: any, index: number) => {
                  const f1 = ekRapor.foto_url_1 || ekRapor.foto_url;
                  const f2 = ekRapor.foto_url_2;
                  
                  return (
                  <div key={ekRapor.id} className="print-page flex flex-col relative bolunmez page-break-before-always h-[1100px]">
                      {/* 🔥 1. KÜÇÜLTÜLMÜŞ KOMPAKT BAŞLIK 🔥 */}
                      {raporTuru === 'amator' ? (
                          <div className="flex items-center justify-center gap-4 mb-3 border-b-[3px] border-double border-red-600 pb-2 text-center shrink-0">
                              <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF Merkez" className="h-10 md:h-12 w-auto drop-shadow-sm" />
                              <div className="flex flex-col">
                                  <h2 className="font-extrabold text-base md:text-lg uppercase tracking-widest text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                                  <h3 className="font-bold text-sm md:text-base uppercase text-black">SAHA KOMİSERİ EK RAPOR (EK-{index + 1})</h3>
                              </div>
                          </div>
                      ) : (
                          <div className="flex items-center justify-between mb-3 pb-2 shrink-0 border-b-2 border-slate-800">
                              <div className="w-1/4 flex justify-start items-center"><img src={GELISIM_SOL_LOGO} crossOrigin="anonymous" alt="TFF Sol" className="h-10 md:h-12 w-auto drop-shadow-sm" /></div>
                              <div className="text-center flex flex-col items-center justify-center w-2/4">
                                  <h2 className="font-extrabold text-sm md:text-base uppercase tracking-widest text-black">TÜRKİYE FUTBOL FEDERASYONU</h2>
                                  <h3 className="font-bold text-[10px] md:text-xs uppercase mt-0.5 text-black">SAHA KOMİSERİ EK RAPOR (EK-{index + 1})</h3>
                              </div>
                              <div className="w-1/4 flex justify-end items-center"><img src={sagLogo} crossOrigin="anonymous" alt="Lig Sağ Logo" className="h-10 md:h-12 w-auto drop-shadow-sm" /></div>
                          </div>
                      )}

                      {/* 🔥 2. KÜÇÜLTÜLMÜŞ MAÇ BİLGİSİ SATIRI 🔥 */}
                      <div className="flex flex-col md:flex-row border border-black text-[10px] md:text-[11px] font-bold mb-3 shrink-0 bg-slate-50">
                          <div className="w-full md:w-1/2 md:border-r border-b md:border-b-0 border-black p-1.5 flex gap-2"><span className="text-slate-500">MÜSABAKA:</span> <span className="uppercase truncate text-black">{mac?.ev_sahibi} - {mac?.misafir_takim}</span></div>
                          <div className="w-full md:w-1/4 md:border-r border-b md:border-b-0 border-black p-1.5 flex gap-2"><span className="text-slate-500">TARİH:</span> <span className="text-black">{guvenliTarih(mac?.tarih)}</span></div>
                          <div className="w-full md:w-1/4 p-1.5 flex gap-2"><span className="text-slate-500">KOD:</span> <span className="text-black">{formatMacKodu(mac?.mac_kodu)}</span></div>
                      </div>

                      {/* 🔥 3. ORANTILI İKİLİ FOTOĞRAF ALANI (DAHA BÜYÜK YÜKSEKLİK) 🔥 */}
                      <div className="grid grid-cols-2 gap-3 md:gap-4 mb-3 shrink-0">
                          <div className="border border-black p-2 h-[400px] flex flex-col items-center justify-center relative bg-slate-50">
                              <h3 className="font-bold text-[9px] md:text-[10px] mb-2 absolute top-0 left-0 bg-white px-2 -mt-2 ml-2 text-black border border-slate-300">1. FOTOĞRAFLI KANIT</h3>
                              {f1 ? (
                                  <img src={f1 as string} crossOrigin="anonymous" alt={`Ek Kanıt 1`} className="max-w-full max-h-full h-auto object-contain shadow-sm" />
                              ) : (
                                  <div className="text-slate-400 text-center tff-no-print"><span className="text-3xl md:text-5xl block mb-1">📸</span><p className="text-[9px] md:text-xs font-bold">1. Görsel (Varsa)</p></div>
                              )}
                          </div>

                          <div className="border border-black p-2 h-[400px] flex flex-col items-center justify-center relative bg-slate-50">
                              <h3 className="font-bold text-[9px] md:text-[10px] mb-2 absolute top-0 left-0 bg-white px-2 -mt-2 ml-2 text-black border border-slate-300">2. FOTOĞRAFLI KANIT</h3>
                              {f2 ? (
                                  <img src={f2 as string} crossOrigin="anonymous" alt={`Ek Kanıt 2`} className="max-w-full max-h-full h-auto object-contain shadow-sm" />
                              ) : (
                                  <div className="text-slate-400 text-center tff-no-print"><span className="text-3xl md:text-5xl block mb-1">📸</span><p className="text-[9px] md:text-xs font-bold">2. Görsel (Opsiyonel)</p></div>
                              )}
                          </div>
                      </div>

                      {/* 🔥 4. YAZI ALANI (ÇİZGİLER KALDIRILDI) VE BİRLEŞİK İMZA 🔥 */}
                      <div className="flex-1 flex flex-col">
                          <h3 className="font-bold text-[10px] md:text-[11px] uppercase mb-1 bg-slate-100 p-1.5 border border-slate-300 text-black">OLAY DETAYI VE EK AÇIKLAMA:</h3>
                          <div className="w-full flex-1 p-3 border border-black whitespace-pre-wrap text-[11px] md:text-xs text-black leading-snug">{ekRapor.text}</div>
                      </div>

                      <div className="mt-2 flex justify-end items-end shrink-0">
                          <div className="text-center w-48">
                              <div className="h-8 mb-1"></div>
                              <div className="text-[13px] md:text-sm font-black uppercase">{typeof komiserTamIsim !== 'undefined' ? komiserTamIsim : ''}</div>
                              <div className="text-[9px] md:text-[10px] font-bold mt-1 text-slate-800">SAHA KOMİSERİ</div>
                          </div>
                      </div>
                  </div>
              )})}

              {/* ========================================================== */}
              {/* DİNAMİK ELİT RAPOR - ESAMELER VE BELGELER (DİNAMİK TAM SAYFA) */}
              {/* ========================================================== */}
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
                              <div key={sayfa.id} className="print-page flex flex-col relative">
                                  <RenderA4Header />
                                  {/* 🔥 İŞTE BURADA: isEk={true} olduğu için skor tabloları bu sayfalarda ÇIKMAYACAK! 🔥 */}
                                  <RenderA4MatchInfo isEk={true} />
                                  <RenderTamSayfaResim url={sayfa.url as string} baslik={sayfa.baslik} />
                                  <RenderA4Footer />
                              </div>
                          ));
                      })()}

                      {/* 🔥 SAĞLIK VE SAHA GÖREVLİLERİ (YENİ SİSTEM DİNAMİK GRID) 🔥 */}
              {(gelisimPrintFotolar['gelisim_saglik'] || gelisimPrintFotolar['gelisim_att'] || gelisimPrintFotolar['gelisim_sedyeci1'] || gelisimPrintFotolar['gelisim_sedyeci2'] || gelisimPrintFotolar['gelisim_saha_gor']) && (
                  <div className="print-page flex flex-col relative">
                      <RenderA4Header />
                      <RenderA4MatchInfo isEk={true} />

                      <h3 className="text-center font-black text-lg tracking-widest uppercase mb-4 py-2 bg-slate-100 border border-slate-300 rounded shrink-0">SAĞLIK VE SAHA GÖREVLİLERİ</h3>

                      <div className="flex-1 grid grid-cols-2 gap-4 content-start">
                          {gelisimPrintFotolar['gelisim_saglik'] && (
                              <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                  <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">DOKTOR KARTI</h4>
                                  <img src={gelisimPrintFotolar['gelisim_saglik'] as string} crossOrigin="anonymous" className="max-w-full h-[300px] mx-auto object-contain" />
                              </div>
                          )}
                          {gelisimPrintFotolar['gelisim_att'] && (
                              <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                  <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">ATT KARTI</h4>
                                  <img src={gelisimPrintFotolar['gelisim_att'] as string} crossOrigin="anonymous" className="max-w-full h-[300px] mx-auto object-contain" />
                              </div>
                          )}
                          {gelisimPrintFotolar['gelisim_sedyeci1'] && (
                              <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                  <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">1. SEDYECİ KARTI</h4>
                                  <img src={gelisimPrintFotolar['gelisim_sedyeci1'] as string} crossOrigin="anonymous" className="max-w-full h-[300px] mx-auto object-contain" />
                              </div>
                          )}
                          {gelisimPrintFotolar['gelisim_sedyeci2'] && (
                              <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                  <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">2. SEDYECİ KARTI</h4>
                                  <img src={gelisimPrintFotolar['gelisim_sedyeci2'] as string} crossOrigin="anonymous" className="max-w-full h-[300px] mx-auto object-contain" />
                              </div>
                          )}
                          {gelisimPrintFotolar['gelisim_saha_gor'] && (
                              <div className="border border-slate-300 p-2 text-center bg-slate-50">
                                  <h4 className="text-xs font-black tracking-widest text-slate-700 mb-2 border-b border-slate-200 pb-1">SAHA TANZİM GÖREVLİSİ</h4>
                                  <img src={gelisimPrintFotolar['gelisim_saha_gor'] as string} crossOrigin="anonymous" className="max-w-full h-[300px] mx-auto object-contain" />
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
  }
  
  const RaporDurumKarti = ({ mac, tip, isArsiv = false }: { mac: any, tip: 'emniyet' | 'teknik' | 'olaysiz' | 'bekleyen' | 'iptal', isArsiv?: boolean }) => {
    let renkSiniflari = { bg: "bg-slate-800", border: "border-slate-700", text: "text-slate-300", badge: "bg-slate-700 text-slate-300" };
    if (tip === 'emniyet') { renkSiniflari = { bg: "bg-red-950/20", border: "border-red-600", text: "text-red-500", badge: "bg-red-600 text-white" }; } 
    else if (tip === 'teknik') { renkSiniflari = { bg: "bg-amber-950/20", border: "border-amber-500", text: "text-amber-500", badge: "bg-amber-600 text-white" }; } 
    else if (tip === 'olaysiz') { renkSiniflari = { bg: "bg-slate-800/80", border: "border-slate-700", text: "text-slate-300", badge: "bg-slate-900 text-white" }; } 
    else if (tip === 'bekleyen') { renkSiniflari = { bg: "bg-purple-950/30", border: "border-purple-500", text: "text-purple-400", badge: "bg-purple-600 text-white" }; }
    else if (tip === 'iptal') { renkSiniflari = { bg: "bg-red-950/10", border: "border-red-900/50", text: "text-red-600", badge: "bg-red-900 text-white opacity-60" }; }

    const isAcik = acikMacId === mac.id; 
    const komiserTamIsim = komiserIsmiBul(mac.komiser_id);
    const macBittiMi = mac.skor_girildi === true && mac.mac_durumu !== 'iptal_edildi';

    return (
      <div className={`mb-3 rounded-xl border-l-4 overflow-hidden shadow-md transition-all ${renkSiniflari.border}`}>
        <button onClick={() => toggleMac(mac.id)} className={`w-full text-left p-4 flex justify-between items-center ${renkSiniflari.bg} hover:brightness-125 transition-all focus:outline-none`}>
            <div className="flex-1 pr-4 w-full">
                <div className="flex items-center flex-wrap gap-2 mb-3">
                  <span className={`${renkSiniflari.badge} px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shadow-sm`}>{formatMacKodu(mac.mac_kodu)}</span>
                  <span className="text-blue-400 text-[10px] font-bold uppercase tracking-wider">{mac.kategori_adi}</span>
                  {tip === 'iptal' && <span className="bg-red-600 text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded animate-pulse">İPTAL EDİLDİ</span>}
                </div>
                <div className="flex flex-col gap-1.5 w-full md:w-3/4 mb-3">
                  <div className="flex justify-between items-center rounded px-2 py-1 bg-slate-900/30">
                      <h3 className={`font-bold text-sm md:text-base uppercase pr-2 truncate w-full ${tip === 'iptal' ? 'text-red-400 line-through opacity-70' : 'text-white'}`}>{mac.ev_sahibi || '-'}</h3>
                      {(tip !== 'bekleyen' && tip !== 'iptal') && <span className="text-lg md:text-xl font-black text-white w-12 text-right tabular-nums">{mac.ev_sahibi_skor !== null ? mac.ev_sahibi_skor : '-'}</span>}
                  </div>
                  <div className="flex justify-between items-center rounded px-2 py-1 bg-slate-900/30">
                        <h3 className={`font-bold text-sm md:text-base uppercase pr-2 truncate w-full ${tip === 'iptal' ? 'text-red-400 line-through opacity-70' : 'text-white'}`}>{mac.misafir_takim || '-'}</h3>
                        {(tip !== 'bekleyen' && tip !== 'iptal') && <span className="text-lg md:text-xl font-black text-white w-12 text-right tabular-nums">{mac.misafir_skor !== null ? mac.misafir_skor : '-'}</span>}
                    </div>
                </div>
                <div className="text-[10px] text-slate-400 font-mono leading-snug mt-1">
                    {mac.saha} <br/> <span className="text-blue-300">{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</span>
                    <div className="sm:hidden mt-2 pt-2 border-t border-slate-700/50 flex items-center gap-2">
                        <span className="font-bold text-slate-500">KOMİSER:</span> <span className="text-emerald-400 font-black">{komiserTamIsim}</span>
                    </div>
                </div>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
                <div className="text-right hidden sm:block">
                    <span className="block text-[10px] uppercase tracking-widest text-slate-500 mb-1">Saha Komiseri</span>
                    <span className="bg-slate-950 text-slate-200 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shadow-inner">{komiserTamIsim}</span>
                </div>
                <span className={`text-xl transition-transform duration-300 ${renkSiniflari.text} ${isAcik ? 'rotate-180' : ''}`}>▼</span>
            </div>
        </button>

        {isAcik && (
          <div className="bg-slate-900 border-t border-slate-800 p-4 md:p-6 animate-fade-in-down">
             {tip === 'emniyet' && (
                 <div className="mb-4 pb-4 border-b border-slate-800 flex justify-between items-center">
                     {!susturulanAlarmlar.includes(mac.id) ? (
                         <button onClick={() => alarmSustur(mac.id)} className="bg-red-950/80 hover:bg-red-900 border border-red-500 text-white px-4 py-2 rounded-lg text-xs font-black tracking-widest transition-colors flex items-center gap-2 shadow-[0_0_10px_rgba(239,68,68,0.5)] animate-pulse">🔇 BU MAÇIN ALARMINI SUSTUR</button>
                     ) : (
                         <span className="bg-slate-900/50 text-slate-500 border border-slate-800 px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-2">🔕 Bu maçın alarmı Yönetim tarafından susturuldu.</span>
                     )}
                 </div>
             )}
             {tip !== 'bekleyen' && (() => {
                 const pDetay = parseDetay(mac.tff_rapor_detaylari);
                 const birlesikNot = mac.rapor_notu || pDetay?.tff_not || '';
                 const gorevliBilgisiVar = Boolean(pDetay?.hakem || pDetay?.y_hakem_1 || pDetay?.y_hakem_2 || pDetay?.hakem_4 || pDetay?.gozlemci || pDetay?.saglik || pDetay?.guvenlik);
                 return (
                 <div className="bg-slate-950 rounded-lg p-4 border border-slate-800 mb-4">
                     {gorevliBilgisiVar && (
                         <div className="mb-4 pb-4 border-b border-slate-800">
                             <h4 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2.5">Müsabaka Görevlileri</h4>
                             <div className="flex flex-col gap-1.5">
                                 {pDetay?.hakem && <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"><span className="text-[11px] text-slate-400 font-bold">HAKEM:</span><span className="text-xs font-black text-white">{turkceBuyukHarf(pDetay.hakem)}</span></div>}
                                 {pDetay?.y_hakem_1 && <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"><span className="text-[11px] text-slate-400 font-bold">1. YARDIMCI HAKEM:</span><span className="text-xs font-black text-white">{turkceBuyukHarf(pDetay.y_hakem_1)}</span></div>}
                                 {pDetay?.y_hakem_2 && <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"><span className="text-[11px] text-slate-400 font-bold">2. YARDIMCI HAKEM:</span><span className="text-xs font-black text-white">{turkceBuyukHarf(pDetay.y_hakem_2)}</span></div>}
                                 {pDetay?.hakem_4 && <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"><span className="text-[11px] text-slate-400 font-bold">4. HAKEM:</span><span className="text-xs font-black text-white">{turkceBuyukHarf(pDetay.hakem_4)}</span></div>}
                                 {pDetay?.gozlemci && <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800"><span className="text-[11px] text-slate-400 font-bold">GÖZLEMCİ:</span><span className="text-xs font-black text-white">{turkceBuyukHarf(pDetay.gozlemci)}</span></div>}
                                 <div className="grid grid-cols-2 gap-2 mt-1">
                                     <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800">
                                         <span className="text-[10px] text-slate-400 font-bold">SAĞLIK:</span>
                                         <span className={`text-[10px] font-black px-2 py-0.5 rounded ${pDetay?.saglik === 'var' || pDetay?.saglik_adi === 'VAR' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-red-950 text-red-400 border border-red-800'}`}>
                                             {pDetay?.saglik === 'var' || pDetay?.saglik_adi === 'VAR' ? 'VAR' : 'YOK'}
                                         </span>
                                     </div>
                                     <div className="flex justify-between items-center bg-slate-900 px-3 py-2 rounded-lg border border-slate-800">
                                         <span className="text-[10px] text-slate-400 font-bold">EMNİYET:</span>
                                         <span className={`text-[10px] font-black px-2 py-0.5 rounded ${pDetay?.guvenlik === 'var' || pDetay?.guvenlik_amiri === 'VAR' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-red-950 text-red-400 border border-red-800'}`}>
                                             {pDetay?.guvenlik === 'var' || pDetay?.guvenlik_amiri === 'VAR' ? 'VAR' : 'YOK'}
                                         </span>
                                     </div>
                                 </div>
                             </div>
                         </div>
                     )}
                     <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-2 border-b border-slate-800 pb-2">Komiserin Olay Notu</h4>
                     <p className={`text-sm font-serif leading-relaxed whitespace-pre-wrap ${tip === 'iptal' ? 'text-red-400 font-bold' : 'text-slate-300'}`}>{birlesikNot || <span className="italic text-slate-600">Not düşülmemiş.</span>}</p>
                     
                     {/* 🔥 YENİ: OPERASYON ZAMAN ÇİZELGESİ (RÖNTGEN) 🔥 */}
                     <div className="mt-4 pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                         <div className="bg-slate-900 border border-slate-700 p-2 rounded flex flex-col shadow-inner">
                             <span className="text-[10px] text-emerald-500 font-bold tracking-widest uppercase mb-1">⚡ HIZLI SKOR ZAMANI</span>
                             <span className="text-xs font-mono text-slate-300">
                                 {parseDetay(mac.tff_rapor_detaylari)?.hizli_skor_saati 
                                     ? new Date(parseDetay(mac.tff_rapor_detaylari).hizli_skor_saati).toLocaleString('tr-TR') 
                                     : (parseDetay(mac.tff_rapor_detaylari)?.islem_saati ? new Date(parseDetay(mac.tff_rapor_detaylari).islem_saati).toLocaleString('tr-TR') : 'Bilinmiyor')}
                             </span>
                         </div>
                         {detayliRaporGosterilirMi(mac.kategori_adi) && (
                             <div className="bg-slate-900 border border-slate-700 p-2 rounded flex flex-col shadow-inner">
                                 <span className="text-[10px] text-blue-400 font-bold tracking-widest uppercase mb-1">📄 DETAYLI RAPOR ZAMANI</span>
                                 <span className="text-xs font-mono text-slate-300">
                                     {parseDetay(mac.tff_rapor_detaylari)?.detayli_rapor_saati 
                                         ? new Date(parseDetay(mac.tff_rapor_detaylari).detayli_rapor_saati).toLocaleString('tr-TR') 
                                         : <span className="text-red-500 opacity-70 font-bold font-sans">Henüz Gönderilmedi</span>}
                                 </span>
                             </div>
                         )}
                     </div>
                 </div>
                 );
             })()}
             
             {detayliRaporGosterilirMi(mac.kategori_adi) && (tip === 'emniyet' || tip === 'teknik' || tip === 'olaysiz') && (() => {
                 const rDetay = parseDetay(mac.tff_rapor_detaylari);
                 const hModu = getHakemGosterimModu(mac.kategori_adi);
                 const ortaBos = !temizHakem(rDetay?.hakem);
                 const yrdBos = hModu !== 'tek_hakem' && (!temizHakem(rDetay?.y_hakem_1) || !temizHakem(rDetay?.y_hakem_2));
                 const hakemEksikMi = Boolean(rDetay?.detayli_kaydedildi && (ortaBos || yrdBos));

                 return (
                 <div className="mt-4 space-y-2.5">
                    {rDetay?.detayli_kaydedildi ? (
                        <div className="tff-no-print space-y-2.5">
                            {hakemEksikMi && (
                                <div className="bg-red-950/80 border-2 border-red-500 p-3.5 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <div className="text-xs font-black text-red-200">
                                        ⚠️ DİKKAT: Bu raporda zorunlu hakem isimleri eksik girilmiş!
                                    </div>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            if (!window.confirm(`${komiserTamIsim} isimli komiserin bu raporunu HAKEM BİLGİLERİ EKSİK olduğu için iade etmek istiyor musunuz?\n\nOnayladığınızda maç komiserin ekranında tekrar "Detaylı Rapor Bekliyor" durumuna düşecek ve hakemleri girmeden gönderemeyecektir.`)) return;
                                            const guncelDetay = { ...rDetay, detayli_kaydedildi: false };
                                            const { error } = await supabase.from('musabakalar').update({ tff_rapor_detaylari: guncelDetay }).eq('id', mac.id);
                                            if (!error) {
                                                sessizMacGuncelle(mac.id, { tff_rapor_detaylari: guncelDetay });
                                                alert('✅ Rapor komisere iade edildi! Komiser hakem bilgilerini girmeden raporu tekrar gönderemeyecek.');
                                            } else {
                                                alert('Hata: ' + error.message);
                                            }
                                        }}
                                        className="bg-red-600 hover:bg-red-500 text-white text-[11px] font-black px-3.5 py-2 rounded-lg shadow shrink-0 tracking-wider"
                                    >
                                        ↩️ HAKEM EKSİK — KOMİSERE İADE ET
                                    </button>
                                </div>
                            )}
                            <button onClick={() => setTamEkranRaporMac(mac)} className="w-full bg-blue-900/40 hover:bg-blue-800/60 text-blue-300 border border-blue-800/50 py-4 rounded-lg font-black text-xs uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-lg">
                                📄 TFF RESMİ TUTANAĞINI EKRANDA GÖR VE İNDİR
                            </button>
                        </div>
                    ) : (
                        <div className="bg-red-950/40 border border-red-900/50 text-red-400 p-3 rounded-lg text-center text-xs font-bold flex items-center justify-center gap-2 animate-pulse">🚨 KOMİSER DETAYLI TFF RAPORUNU HENÜZ GÖNDERMEDİ</div>
                    )}
                 </div>
                 );
             })()}
             {!isArsiv && mac.mac_durumu !== 'iptal_edildi' && !macBittiMi && (
                 <div className="flex justify-end gap-3 mt-4 border-t border-slate-800 pt-4"><button onClick={() => macIptalEt(mac.id)} className="bg-red-950/40 hover:bg-red-800/80 text-red-500 border border-red-900 px-3 py-1.5 rounded text-xs font-bold transition-colors">⛔ MAÇI İPTAL ET</button><button onClick={() => setDegisimAcikMacId(degisimAcikMacId === mac.id ? null : mac.id)} className="bg-blue-900/40 hover:bg-blue-800/80 text-blue-400 border border-blue-800/50 px-3 py-1.5 rounded text-xs font-bold transition-colors">🔄 KOMİSER DEĞİŞTİR</button></div>
             )}
             {!isArsiv && degisimAcikMacId === mac.id && mac.mac_durumu !== 'iptal_edildi' && !macBittiMi && (
                 <div className="mt-3 p-3 bg-slate-950 rounded-lg border border-blue-900/50 flex flex-col sm:flex-row gap-2 animate-fade-in-down"><select value={yeniKomiserId} onChange={(e) => setYeniKomiserId(e.target.value)} className="flex-1 bg-slate-900 text-white border border-slate-700 rounded px-3 py-2 text-xs focus:outline-none focus:border-blue-500 font-bold cursor-pointer"><option value="">-- Devredilecek Yeni Komiseri Seçin --</option>{tumKomiserler.sort((a,b) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map(k => (<option key={k.komiser_id} value={k.komiser_id}>{k.ad_soyad}</option>))}</select><button onClick={() => islemYapDevir(mac.id)} className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded">DEVRİ ONAYLA</button></div>
             )}
          </div>
        )}
      </div>
    )
  }

  const gosterilenMaclar = goruntulenenHafta !== null ? (haftalikGruplar[goruntulenenHafta] || []) : [];
  // 🔥 DÜZELTME: Sadece geçmiş haftalar arşivdir. Gelecek haftalar tam erişime açıktır! 🔥
  const isArsiv = goruntulenenHafta !== null && goruntulenenHafta < globalAktifHaftaNo;

  // 🔥 SADECE BU HAFTA VE GELECEK HAFTALAR İÇİN GİZLİ İHRAÇ RADARI (GEÇMİŞ HAFTALARA ASLA DOKUNMAZ!) 🔥
  const aktifHaftaSiniri = haftaNoHesapla(Date.now());

  const gizliDisiplinVarMi = (m: any): boolean => {
      if (!m || m.olay_durumu !== 'olaysiz') return false;

      // Geçmiş haftalardaki maçlara kesinlikle dokunma (Sadece içinde bulunduğumuz hafta ve ilerisi)
      const macHaftaNo = m.tarih ? haftaNoHesapla(cumaBul(m.tarih)) : 0;
      if (macHaftaNo < aktifHaftaSiniri) return false;

      const d = parseDetay(m.tff_rapor_detaylari);
      const evVar = Array.isArray(d?.ihrac_ev) && d.ihrac_ev.some((x: any) => x && (String(x.forma || '').trim() || String(x.isim || '').trim() || String(x.lisans || '').trim()));
      const misVar = Array.isArray(d?.ihrac_mis) && d.ihrac_mis.some((x: any) => x && (String(x.forma || '').trim() || String(x.isim || '').trim() || String(x.lisans || '').trim()));
      if (evVar || misVar) return true;

      const birlesikMetin = [
          m.rapor_notu || '',
          d?.tff_not || '',
          ...(Array.isArray(d?.ek_raporlar) ? d.ek_raporlar.map((ek: any) => ek?.text || '') : [])
      ].join(' ');

      let norm = turkceBuyukHarf(birlesikMetin)
          .replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G')
          .replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
          .replace(/\s+/g, ' ').trim();
      if (norm.length < 4) return false;

      norm = norm
          .replace(/(?:HERHANGI\s+BIR\s+)?(?:OLAY|IHRAC|KIRMIZI\s*KART|SARI\s*KART|KART|SORUN|TASKINLIK|KAVGA)(?:\s+(?:VE|VEYA|YADA|ILE)\s+(?:OLAY|IHRAC|KIRMIZI\s*KART|KART|SORUN|TASKINLIK|KAVGA))*\s+(?:YOKTUR|YOK|OLMADI|OLMAMISTIR|YASANMADI|YASANMAMISTIR|CIKMADI|CIKMAMISTIR|GORULMEDI|GORULMEMISTIR|GOSTERILMEDI|GOSTERILMEMISTIR|BULUNMAMAKTADIR)/g, ' ')
          .replace(/(?:IHRAC|KIRMIZI\s*KART|OLAY)\s+(?:OLMADAN|OLMAKSIZIN|YASANMADAN)/g, ' ');

      return [
          /\bIHRAC\b/, /\bIHRACI\b/, /\bKIRMIZI\s*KART/, /\bDIREKT\s*KIRMIZI/,
          /(?:\b2\s*\.|\bIKINCI|\bCIFT)\s*SARI/,
          /\bSARIDAN\s*(?:IHRAC|ATIL|OYUN\s*DISI|KIRMIZI)/,
          /\bSARI\s*KARTTAN\s*(?:IHRAC|ATIL|OYUN\s*DISI|KIRMIZI)/,
          /\bOYUNDAN\s*ATIL/, /\bOYUN\s*DISI\s*(?:KAL|BIRAK|EDIL|OL)/,
          /\bTRIBUNE\s*GONDER/, /\bSAHA\s*DISINA\s*(?:GONDER|CIKAR|ATIL)/
      ].some((rx) => rx.test(norm));
  };

  // Sadece BU HAFTA ve İLERİSİNDE yanlışlıkla "olaysiz" girilmiş ihraçlı maçları "teknik_olay" olarak düzelt
  useEffect(() => {
      if (!girisYapildi || !Array.isArray(sezonlukMaclar) || sezonlukMaclar.length === 0) return;
      const yanlisOlaysizIdler = sezonlukMaclar
          .filter((m: any) => m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.olay_durumu === 'olaysiz' && gizliDisiplinVarMi(m))
          .map((m: any) => m.id);

      if (yanlisOlaysizIdler.length === 0) return;

      (async () => {
          const { error } = await supabase.from('musabakalar').update({ olay_durumu: 'teknik_olay' }).in('id', yanlisOlaysizIdler);
          if (!error) {
              const idSet = new Set(yanlisOlaysizIdler);
              setSezonlukMaclar((prev) => prev.map((m) => idSet.has(m.id) ? { ...m, olay_durumu: 'teknik_olay' } : m));
              setHaftalikGruplar((prev) => {
                  const yeni: Record<number, any[]> = {};
                  Object.keys(prev).forEach((h) => {
                      yeni[Number(h)] = (prev[Number(h)] || []).map((m) => idSet.has(m.id) ? { ...m, olay_durumu: 'teknik_olay' } : m);
                  });
                  return yeni;
              });
          }
      })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [girisYapildi, sezonlukMaclar.length]);

  const emniyetlikMaclar = gosterilenMaclar.filter(m => m.skor_girildi && m.olay_durumu === 'emniyetlik_olay' && m.mac_durumu !== 'iptal_edildi')
  const teknikMaclar = gosterilenMaclar.filter(m => m.skor_girildi && (m.olay_durumu === 'teknik_olay' || m.olay_durumu === 'hava_muhalefeti' || m.olay_durumu === 'saha_sorunu' || gizliDisiplinVarMi(m)) && m.mac_durumu !== 'iptal_edildi')
  const olaysizMaclar = gosterilenMaclar.filter(m => m.skor_girildi && m.olay_durumu === 'olaysiz' && !gizliDisiplinVarMi(m) && m.mac_durumu !== 'iptal_edildi')
  const iptalEdilenMaclar = gosterilenMaclar.filter(m => m.mac_durumu === 'iptal_edildi')
  const bekleyenMaclar = gosterilenMaclar.filter(m => !m.tebellug_edildi && !m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null')
  const atanmayanMaclar = gosterilenMaclar.filter(m => (!m.komiser_id || m.komiser_id === 'null' || m.komiser_id === '') && m.mac_durumu !== 'iptal_edildi');
  
  const gelecekHaftaNo = seciliAdminMazeretHafta !== null ? seciliAdminMazeretHafta : (globalAktifHaftaNo + 1);
  const gelecekHaftaMazeretleri = (tumMazeretler || []).filter(m => Number(m.hafta_no) === Number(gelecekHaftaNo)).map(m => {
      const komiserData = tumKomiserler.find(k => String(k.komiser_id) === String(m.komiser_id));
      return { ...m, isim: komiserData ? komiserData.ad_soyad : 'Bilinmeyen Komiser' };
  });

  const islemZamaniAl = (m: any) => {
      const d = parseDetay(m.tff_rapor_detaylari);
      return d.islem_saati || 0;
  }

  const maxOlaysiz = olaysizMaclar.length > 0 ? Math.max(...olaysizMaclar.map(islemZamaniAl)) : -1;
  const maxTeknik = teknikMaclar.length > 0 ? Math.max(...teknikMaclar.map(islemZamaniAl)) : -1;
  const maxEmniyet = emniyetlikMaclar.length > 0 ? Math.max(...emniyetlikMaclar.map(islemZamaniAl)) : -1;
  const maxBekleyen = bekleyenMaclar.length > 0 ? Math.max(...bekleyenMaclar.map(islemZamaniAl)) : -1;

  olaysizMaclar.sort((a,b) => islemZamaniAl(b) - islemZamaniAl(a));
  teknikMaclar.sort((a,b) => islemZamaniAl(b) - islemZamaniAl(a));
  emniyetlikMaclar.sort((a,b) => islemZamaniAl(b) - islemZamaniAl(a));
  bekleyenMaclar.sort(siralamaFiltresi);

  const dinamikKategoriler = [
      { id: 'emniyet', tip: 'emniyet', baslik: 'KIRMIZI KATEGORİ (EMNİYETLİK)', maclar: emniyetlikMaclar, maxZaman: maxEmniyet, acik: kategoriKirmiziAcik, setAcik: setKategoriKirmiziAcik, icon: '🚨', bgClass: 'bg-red-950 border border-red-900 text-red-500', btnClass: 'bg-red-600 text-white', hoverText: 'text-red-500' },
      { id: 'teknik', tip: 'teknik', baslik: 'SARI KATEGORİ (TEKNİK İHRAÇLAR)', maclar: teknikMaclar, maxZaman: maxTeknik, acik: kategoriDisiplinAcik, setAcik: setKategoriDisiplinAcik, icon: '⚠️', bgClass: 'bg-amber-950 border border-amber-900 text-amber-500', btnClass: 'bg-amber-600 text-white', hoverText: 'text-amber-500' },
           { id: 'olaysiz', tip: 'olaysiz', baslik: 'SORUNSUZ / OLAYSIZ BİTENLER', maclar: olaysizMaclar, maxZaman: maxOlaysiz, acik: kategoriOlaysizAcik, setAcik: setKategoriOlaysizAcik, icon: '✅', bgClass: 'bg-emerald-950/40 border border-emerald-900 text-emerald-400', btnClass: 'bg-emerald-600 text-white', hoverText: 'text-emerald-400' }
  ];

  dinamikKategoriler.sort((a,b) => b.maxZaman - a.maxZaman);

  const aktifEmniyetlikler = emniyetlikMaclar.filter(m => !susturulanAlarmlar.includes(m.id));
  const sirenAktif = aktifEmniyetlikler.length > 0;

  useEffect(() => {
      let interval: any;
      let audioCtx: any;
      if (girisYapildi && sirenAktif) {
          try {
              const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
              audioCtx = new AudioContext();
              interval = setInterval(() => {
                  if (audioCtx.state === 'suspended') audioCtx.resume();
                  const osc = audioCtx.createOscillator();
                  const gainNode = audioCtx.createGain();
                  osc.type = 'square';
                  osc.frequency.setValueAtTime(800, audioCtx.currentTime); 
                  
                  gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
                  gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.05); 
                  gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5); 
                  
                  osc.connect(gainNode);
                  gainNode.connect(audioCtx.destination);
                  osc.start(audioCtx.currentTime);
                  osc.stop(audioCtx.currentTime + 0.6);
              }, 1000); 
          } catch(e) {
              console.log("Tarayıcınız ses API'sini engelliyor olabilir.");
          }
      }
      return () => { 
          if (interval) clearInterval(interval); 
          if (audioCtx && audioCtx.state !== 'closed') audioCtx.close();
      }
  }, [sirenAktif, girisYapildi]);

  const aramaSonuclari = genelArama.trim().length >= 2 ? sezonlukMaclar.filter(m => {
      const arama = genelArama.toLocaleUpperCase('tr-TR');
      const kName = komiserIsmiBul(m.komiser_id).toLocaleUpperCase('tr-TR');
      return (
          String(m.mac_kodu || '').toLocaleUpperCase('tr-TR').includes(arama) ||
          String(m.ev_sahibi || '').toLocaleUpperCase('tr-TR').includes(arama) ||
          String(m.misafir_takim || '').toLocaleUpperCase('tr-TR').includes(arama) ||
          String(m.saha || '').toLocaleUpperCase('tr-TR').includes(arama) ||
          String(m.kategori_adi || '').toLocaleUpperCase('tr-TR').includes(arama) ||
          kName.includes(arama)
      );
  }).sort(siralamaFiltresi).reverse() : [];

  if (!girisYapildi) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-4 border-red-600 border-t-transparent rounded-full animate-spin mb-4 shadow-[0_0_15px_rgba(220,38,38,0.5)]"></div>
        <h1 className="text-white text-2xl font-black animate-pulse tracking-widest drop-shadow-lg">KARARGAH AÇILIYOR...</h1>
        <p className="text-slate-400 text-sm mt-2 font-bold tracking-widest">VIP KİMLİK DOĞRULANIYOR</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f172a] font-sans text-slate-200">
      
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes siren-police {
            0%, 100% { box-shadow: 0 0 25px rgba(239, 68, 68, 0.8); border-color: #ef4444; background-color: rgba(69, 10, 10, 0.95); }
            50% { box-shadow: 0 0 25px rgba(59, 130, 246, 0.8); border-color: #3b82f6; background-color: rgba(30, 58, 138, 0.95); }
        }
        .police-siren-active { animation: siren-police 0.8s infinite; }
      `}} />

      <header className="bg-slate-950 border-b border-slate-800 sticky top-0 z-50 shadow-xl tff-no-print">
        <div className="max-w-7xl mx-auto px-3 py-2 md:px-4 md:py-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-2 md:gap-4">
          
         {/* MOBİL VE MASAÜSTÜ ÜST SATIR */}
          <div className="flex items-center justify-between w-full md:w-auto">
            <div className="flex items-center gap-2 md:gap-3">
              {/* TR Emojisi yerine Resmi Arma Eklendi */}
              <img src="/logo.png" alt="Dernek Logosu" className="w-10 h-10 md:w-12 md:h-12 object-contain drop-shadow-md" />
              <div>
                <h1 className="text-white font-bold text-lg md:text-xl tracking-wider">
                  {aktifAdmin?.sehir ? aktifAdmin.sehir.toLocaleUpperCase('tr-TR') : 'ŞUBE'} SAHAKOM OPERASYON MERKEZİ
                </h1>
                <p className="text-slate-400 text-[10px] md:text-xs font-mono mt-0.5">TFF YÖNETİM ({globalAktifHaftaNo}. HAFTA)</p>
              </div>
            </div>
            {/* MOBİL İÇİN HIZLI ÇIKIŞ/YENİLE VE RADAR */}
            <div className="flex items-center gap-1 md:hidden">
                <button onClick={() => setOtomatikYenile(!otomatikYenile)} className={`px-3 py-2 rounded-lg text-[10px] font-bold transition-colors border shadow-inner ${otomatikYenile ? 'bg-blue-900/40 text-blue-400 border-blue-800/50' : 'bg-red-900/50 text-red-400 border-red-800/50 animate-pulse'}`}>{otomatikYenile ? '📡' : '⏸️'}</button>
                <button onClick={() => veriGetir(false)} className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold transition-colors">🔄</button>
                <button onClick={() => { localStorage.removeItem('aktifAdminKodu'); localStorage.removeItem('aktifAdminSifre'); window.location.href = '/'; }} className="bg-red-900/50 hover:bg-red-900 text-red-400 border border-red-900/50 px-3 py-2 rounded-lg text-[10px] font-bold transition-colors">ÇIKIŞ</button>
            </div>
          </div>
          {/* BUTONLAR (Mobilde yatay kaydırılabilir, Masaüstünde wrap) */}
          <div className="flex overflow-x-auto md:flex-wrap items-center gap-2 w-full md:w-auto pb-1 md:pb-0 custom-scrollbar flex-nowrap md:justify-end">
             <button onClick={() => setFinansModalAcik(true)} className="shrink-0 bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-500 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg">BORDROLAR</button>
             <button onClick={() => setVizeModalAcik(true)} className="shrink-0 bg-cyan-700 hover:bg-cyan-600 text-white border border-cyan-400 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg">🪪 EVRAKLAR / VİZE</button>
             <button onClick={() => setBultenModalAcik(true)} className="shrink-0 bg-purple-600 hover:bg-purple-700 text-white border border-purple-500 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg">📋 BÜLTEN</button>
             <button onClick={() => setExcelModalAcik(true)} className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg">📥 EXCEL</button>
             <button onClick={() => { setSistemYonetimModalAcik(true); setManuelMacKodu(otomatikMacKoduBul()); }} className="shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-500 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg">⚙️ SİSTEM</button>
             <button onClick={mukerrerleriTemizle} className="shrink-0 bg-amber-600 hover:bg-amber-700 text-white border border-amber-500 px-3 py-1.5 rounded-md text-[10px] md:text-xs font-black tracking-widest transition-colors shadow-lg hidden md:block">🧹 TEMİZLE</button>
             
             {/* MASAÜSTÜ İÇİN RADAR, YENİLE VE ÇIKIŞ */}
             <button onClick={() => setOtomatikYenile(!otomatikYenile)} className={`shrink-0 px-3 py-1.5 rounded-md text-xs font-black tracking-widest transition-colors hidden md:flex items-center gap-1 border shadow-inner ${otomatikYenile ? 'bg-blue-900/40 text-blue-400 border-blue-800/50 hover:bg-blue-800/60' : 'bg-red-900/50 text-red-400 border-red-800/50 hover:bg-red-800/60 animate-pulse'}`}>
                 {otomatikYenile ? '📡 RADAR AÇIK' : '⏸️ RADARI DURDUR'}
             </button>
             <button onClick={() => veriGetir(false)} className="shrink-0 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 px-3 py-1.5 rounded text-xs font-bold transition-colors hidden md:block">🔄 YENİLE</button>
             <button onClick={() => { localStorage.removeItem('aktifAdminKodu'); localStorage.removeItem('aktifAdminSifre'); window.location.href = '/'; }} className="shrink-0 bg-red-900/50 hover:bg-red-900 text-red-400 border border-red-900/50 px-3 py-1.5 rounded-md text-xs font-black tracking-widest transition-colors hidden md:block">ÇIKIŞ YAP</button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 relative">
        <AdminVizeEvrakMerkeziModal
            acik={vizeModalAcik}
            onKapat={() => setVizeModalAcik(false)}
            aktifAdmin={aktifAdmin}
            tumKomiserler={tumKomiserler}
        />
        
        {finansModalAcik && (
            <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm tff-no-print">
                <div className="bg-slate-900 border-2 border-emerald-500 rounded-2xl w-full max-w-6xl max-h-[95vh] overflow-hidden flex flex-col shadow-2xl animate-fade-in-up">
                    <div className="bg-emerald-900/40 p-4 border-b border-emerald-500/50 flex justify-between items-center shrink-0">
                        <h2 className="text-base md:text-xl font-black text-emerald-400 tracking-widest uppercase flex items-center gap-2">
                            <span className="text-2xl"></span>  BORDROLAR VE BORDRO MERKEZİ
                        </h2>
                        <button onClick={() => setFinansModalAcik(false)} className="text-slate-400 hover:text-white font-bold text-3xl leading-none transition-colors ml-2">✕</button>
                    </div>
                    
                    <div className="flex bg-slate-800 border-b border-slate-700 p-3 gap-2 overflow-x-auto custom-scrollbar shrink-0">
                        {aylarListesi.length === 0 ? (
                            <span className="text-slate-500 text-sm font-bold p-2">Kayıtlı bordro dönemi bulunmuyor.</span>
                        ) : (
                            aylarListesi.map(ay => (
                                <button 
                                    key={ay} 
                                    onClick={() => setSeciliBordroAy(ay)} 
                                    className={`px-4 py-2 font-black uppercase tracking-widest text-xs rounded-lg transition-colors whitespace-nowrap ${seciliBordroAy === ay ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-900 text-slate-400 hover:bg-slate-700 hover:text-white border border-slate-700'}`}
                                >
                                    {aylarIsim[Number(ay.split('-')[1]) - 1]} {ay.split('-')[0]}
                                </button>
                            ))
                        )}
                    </div>

                    <div className="p-4 md:p-6 overflow-y-auto flex-1 custom-scrollbar bg-[#0f172a]">
                        {!seciliBordroAy ? (
                            <div className="text-center text-slate-500 py-10 font-bold tracking-widest">
                                <span className="text-5xl block mb-4">📅</span>
                                LÜTFEN YUKARIDAN BİR BORDRO DÖNEMİ SEÇİNİZ
                            </div>
                        ) : (
                            <div className="animate-fade-in-up">
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-md">
                                    <div>
                                        <h3 className="text-white font-black text-lg uppercase tracking-widest">{seciliBordroAy} DÖNEMİ HAKEDİŞLERİ</h3>
                                        <p className="text-emerald-400 text-xs font-bold mt-1">Bu dönemde {seciliAyBordroData.length} komiser görev almıştır.</p>
                                    </div>
                                    <button onClick={topluBordroExcelIndir} className="w-full md:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 px-6 rounded-lg shadow-lg flex items-center justify-center gap-2 transition-transform hover:scale-105 border border-emerald-400 text-xs tracking-widest">
                                        <span>📊</span> TÜM LİSTEYİ EXCEL'E AKTAR (BANKA İÇİN)
                                    </button>
                                </div>

                                <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-x-auto shadow-inner">
                                    <table className="w-full text-left text-xs text-slate-300 min-w-[800px]">
                                        <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider">
                                            <tr>
                                                <th className="px-4 py-4 border-b border-slate-700">Komiser Adı Soyadı</th>
                                                <th className="px-4 py-4 border-b border-slate-700">T.C. Kimlik</th>
                                                <th className="px-4 py-4 border-b border-slate-700">Banka / IBAN Bilgisi</th>
                                                <th className="px-4 py-4 border-b border-slate-700 text-center">Toplam Maç</th>
                                                <th className="px-4 py-4 border-b border-slate-700 text-center">İşlem</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {seciliAyBordroData.map((k, i) => (
                                                <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/50 transition-colors">
                                                    <td className="px-4 py-4">
                                                        <div className="font-bold text-white uppercase">{turkceBuyukHarf(k.ad_soyad)}</div>
                                                        <div className="text-[10px] text-slate-500 font-mono mt-1">SİCİL: {k.komiser_id}</div>
                                                    </td>
                                                    <td className="px-4 py-4">
                                                        {k.tc ? <span className="font-mono text-emerald-400 font-bold">{k.tc}</span> : <span className="text-red-500 text-[10px] font-bold bg-red-950/30 px-2 py-1 rounded">GİRİLMEDİ</span>}
                                                    </td>
                                                    <td className="px-4 py-4">
                                                        {k.iban ? (
                                                            <div>
                                                                <div className="font-bold text-blue-300">{k.banka}</div>
                                                                <div className="font-mono text-[10px] text-emerald-400 mt-1">{k.iban}</div>
                                                            </div>
                                                        ) : (
                                                            <span className="text-red-500 text-[10px] font-bold bg-red-950/30 px-2 py-1 rounded">BİLGİLER EKSİK</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-4 text-center">
                                                        <span className="bg-slate-700 text-white font-black px-3 py-1.5 rounded-lg border border-slate-600 inline-block w-12 text-center">{k.profCount + k.amatorCount}</span>
                                                    </td>
                                                    <td className="px-4 py-4 text-center">
                                                        <button 
                                                            onClick={() => setAcikAdminBordroKomiser(k)} 
                                                            className="bg-slate-700 hover:bg-slate-600 text-white text-[10px] font-bold px-3 py-2 rounded shadow transition-colors border border-slate-500 flex items-center gap-2 justify-center w-full"
                                                        >
                                                            <span>📄</span> BORDRO (PDF) GÖR
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

        {acikAdminBordroKomiser && (
            <div className="fixed inset-0 bg-black/90 z-[150] flex flex-col backdrop-blur-sm tff-no-print">
                <div className="bg-slate-900 p-4 border-b border-slate-700 flex justify-between items-center shrink-0 shadow-lg">
                    <h2 className="text-xs md:text-lg font-black text-white tracking-widest uppercase flex-1 pr-4 flex items-center gap-2"><span className="text-2xl">🖨️</span> {turkceBuyukHarf(acikAdminBordroKomiser.ad_soyad)} BORDROSU ({seciliBordroAy})</h2>
                    <div className="flex items-center gap-3 shrink-0">
                        <button onClick={adminBordroIndirYazdir} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 md:px-4 md:py-2 rounded text-[10px] md:text-xs font-bold tracking-widest shadow-lg flex items-center gap-2 transition-colors">🖨️ PDF İNDİR / YAZDIR</button>
                        <button onClick={() => setAcikAdminBordroKomiser(null)} className="text-slate-400 hover:text-red-500 font-bold text-2xl md:text-3xl leading-none transition-colors">✕</button>
                    </div>
                </div>
                <div className="flex-1 overflow-auto bg-slate-300 p-2 md:p-8 flex justify-center items-start custom-scrollbar">
                    <div className="shadow-2xl bg-white w-full max-w-[800px] transform origin-top mx-auto">
                        <div id="admin-bordro-print-area" className="w-full bg-white p-6 relative font-sans text-black mobile-zoom">
                              <style dangerouslySetInnerHTML={{__html: `@media (max-width: 768px) { .mobile-zoom { zoom: 0.5; } }`}} />
                              
                              <h1 className="text-center font-bold text-xl uppercase mb-6 tracking-wide">{turkceBuyukHarf(aktifAdmin?.sehir || 'İZMİR')} SAHA KOMİSERLERİ DERNEK BAŞKANLIĞINA</h1>
                              
                              <table className="w-full text-xs font-bold mb-6 border-collapse border border-black text-left">
                                  <tbody>
                                      <tr><td className="border border-black p-1.5 w-1/4 bg-slate-100/50">ADI SOYADI</td><td className="border border-black p-1.5 w-3/4 uppercase">{turkceBuyukHarf(acikAdminBordroKomiser.ad_soyad)}</td></tr>
                                      <tr><td className="border border-black p-1.5 bg-slate-100/50">T.C. KİMLİK NO</td><td className="border border-black p-1.5 px-3 font-mono">{acikAdminBordroKomiser.tc || '-'}</td></tr>
                                      <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA</td><td className="border border-black p-1.5 px-3">{acikAdminBordroKomiser.banka || '-'}</td></tr>
                                      <tr><td className="border border-black p-1.5 bg-slate-100/50">ŞUBE KODU</td><td className="border border-black p-1.5 px-3">{acikAdminBordroKomiser.sube || '-'}</td></tr>
                                      <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA HESAP NO</td><td className="border border-black p-1.5 px-3 font-mono">{acikAdminBordroKomiser.hesap || '-'}</td></tr>
                                      <tr><td className="border border-black p-1.5 bg-slate-100/50">BANKA IBAN NO</td><td className="border border-black p-1.5 px-3 font-mono text-blue-800">{acikAdminBordroKomiser.iban || '-'}</td></tr>
                                  </tbody>
                              </table>

                              <div className="text-[10px] mb-8 relative">
                                  <p className="uppercase mb-8">{String(seciliBordroAy).replace('-', '/')} AYIN DA GÖREV ALDIĞIM MAÇ<br/>VE YOL ÜCRETLERİ AŞAĞIDAKİ GİBİDİR. TAHSİL EDİLDİĞİNDE YUKARIDAKİ<br/>BANKA HESABIMA YATIRILMASINI ARZ EDERİM.</p>
                                  <div className="absolute right-0 top-6 text-center">
                                      <div className="font-bold mb-6">İMZA</div>
                                      <div className="uppercase">{turkceBuyukHarf(acikAdminBordroKomiser.ad_soyad)}</div>
                                  </div>
                              </div>

                              <div className="text-[9px] mb-4 font-bold tracking-tight">
                                  <p>(lütfen tüm açıklamaları okuduktan sonra eksiksiz doldurunuz)</p>
                                  <p>lütfen ay sonlarında veya engeç takip eden ayın 5'ine kadar gönderiniz.</p>
                                  <p>Göndermiyenlerin ücretleri bankada bekletilecek ve bir sonraki ayın ücretleri ile birlikte ödenecektir</p>
                                  <p>Her ayın 1-31 arasındaki müsabakalar yazılacaktır.Diğer aya denk gelen müsabakalar yazılmayacaktır</p>
                                  <br/>
                                  <p>1.<span className="text-red-600">PROFESYONEL MÜSABAKALARI EN ÜST BÖLÜME YAZINIZ.ÜCRET ALINDI YSA ALINDI OLARAK BELİRTİNİZ</span></p>
                                  <p>2.)MÜSABAKA NEVİ MUHAKKAK YAZILACAKTIR. (S.L-U-19.1AK.U11 GİBİ)</p>
                                  <p>3.)U14-U13-U11 MÜSABAKALARINDA HARCIRAH ÖDENMEMEKTEDİR.İÇ MAÇ SAYILACAK.<br/>DEPLASMANDA BU MAÇLARIN YOL ÜCRETİ DERNEK TARAFINDAN KARŞILANACAKTIR.</p>
                                  <p>4.)HER NEVİDEKİ MÜSABAKALARDA MERKEZ İLÇELERE YOL PARASI YAZMAYINIZ.<br/>GÜZELBAHÇE -YELKİYE-MENDERESE -HARMANDALI YA KADAR OLAN MÜSABAKALARA YOL PARASI YAZILMAYACAKTIR</p>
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
                                          <th className="border border-black p-1 w-16">YOL</th>
                                          <th className="border border-black p-1 w-28 text-[8px]">ÜCRET ALINDI / ALINMADI</th>
                                      </tr>
                                  </thead>
                                  <tbody>
                                      {(() => {
                                          const profMaclar = acikAdminBordroKomiser.maclar.filter((m:any) => getAnaKategori(m.kategori_adi) === 'profesyonel').sort(siralamaFiltresi);
                                          
                                          if (profMaclar.length === 0) {
                                              return <tr><td className="border border-black p-1 h-6"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-left"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-slate-300">-</td></tr>;
                                          }
                                          
                                          return profMaclar.map((m:any, i:number) => (
                                              <tr key={i}>
                                                  <td className="border border-black p-1"></td>
                                                  <td className="border border-black p-1">{guvenliTarih(m.tarih)}</td>
                                                  <td className="border border-black p-1 text-left uppercase">{turkceBuyukHarf(m.ev_sahibi)}</td>
                                                  <td className="border border-black p-1 uppercase">{turkceBuyukHarf(m.kategori_adi)}</td>
                                                  <td className="border border-black p-1"></td>
                                                  <td className="border border-black p-1 font-bold text-slate-400">-</td>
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
                                          const amatorMaclar = acikAdminBordroKomiser.maclar.filter((m:any) => getAnaKategori(m.kategori_adi) !== 'profesyonel').sort(siralamaFiltresi);
                                          
                                          if (amatorMaclar.length === 0) {
                                              return <tr><td className="border border-black p-1 h-6"></td><td className="border border-black p-1"></td><td className="border border-black p-1 text-left"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td><td className="border border-black p-1"></td></tr>;
                                          }

                                          return amatorMaclar.map((m:any, i:number) => (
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
                                          <td colSpan={2} className="border border-black p-1 text-left bg-slate-100/50">TOPLAM İÇ MAÇ</td>
                                          <td className="border border-black p-1 font-black text-sm">{acikAdminBordroKomiser.amatorCount}</td>
                                          <td colSpan={2} className="border border-black p-1 bg-slate-100/50">TOPLAM DIŞ MAÇ</td>
                                          <td className="border border-black p-1 text-left bg-slate-100/50"><span className="float-left">TOPLAM YOL ÜCRETİ</span></td>
                                      </tr>
                                  </tbody>
                              </table>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {bultenModalAcik && (
            <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm tff-no-print">
                <div className="bg-slate-200 rounded-2xl w-full max-w-7xl max-h-[95vh] overflow-hidden flex flex-col shadow-2xl animate-fade-in-up">
                    <div className="bg-slate-900 p-4 border-b border-slate-700 flex justify-between items-center shrink-0">
                        <h2 className="text-base md:text-xl font-black text-white tracking-widest uppercase flex items-center gap-2">
                            📋 {goruntulenenHafta}. HAFTA BÜLTEN VE PANORAMA
                        </h2>
                        <div className="flex items-center gap-4 flex-wrap justify-end">
                            <button onClick={() => indirExcel()} className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded text-xs font-bold tracking-widest shadow-lg flex items-center gap-2 transition-colors">📊 EXCEL İNDİR</button>
                            <button onClick={() => setBultenModalAcik(false)} className="text-slate-400 hover:text-red-500 font-bold text-3xl leading-none transition-colors ml-2">✕</button>
                        </div>
                    </div>
                    
                    <div className="flex bg-slate-800 border-b border-slate-700">
                        <button onClick={() => setBultenTab('gorev')} className={`flex-1 py-4 font-black uppercase tracking-widest text-xs transition-colors ${bultenTab === 'gorev' ? 'bg-purple-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>📅 MAÇ ÖNCESİ (GÖREV LİSTESİ)</button>
                        <button onClick={() => setBultenTab('sonuc')} className={`flex-1 py-4 font-black uppercase tracking-widest text-xs transition-colors ${bultenTab === 'sonuc' ? 'bg-purple-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>🏆 MAÇ SONRASI (TOPLU SONUÇLAR)</button>
                    </div>

                    <div className="p-4 overflow-y-auto flex-1 custom-scrollbar bg-slate-100">
                        <div id="bulten-print-area" className="w-full bg-white p-6 border border-slate-300 shadow-xl relative font-sans min-h-full">
                            <div className="flex justify-between items-center border-b-[3px] border-double border-slate-800 pb-4 mb-6">
                                <img src={AMATOR_MERKEZ_LOGO} crossOrigin="anonymous" alt="TFF Logo" className="h-16 w-auto" />
                                <div className="text-center flex-1 px-4">
                                    <h2 className="font-black text-xl uppercase tracking-widest text-black">{turkceBuyukHarf(aktifAdmin?.sehir || 'İZMİR')} SAHA KOMİSERLERİ DERNEĞİ</h2>
                                    <p className="font-bold text-sm mt-1 text-slate-800">{goruntulenenHafta}. HAFTA {bultenTab === 'gorev' ? 'MÜSABAKA GÖREV LİSTESİ (MAÇ ÖNCESİ)' : 'TOPLU MÜSABAKA SONUÇLARI (MAÇ SONRASI)'}</p>
                                </div>
                                <div className="h-16 w-16"></div> 
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-[11px] md:text-xs border-collapse border border-slate-300 bg-white text-black min-w-max">
                                    <thead className="bg-slate-200 text-slate-800">
                                        <tr>
                                            <th className="border border-slate-300 p-2 font-black text-center">KOD</th>
                                            <th className="border border-slate-300 p-2 font-black text-center">TARİH</th>
                                            <th className="border border-slate-300 p-2 font-black text-center">SAAT</th>
                                            <th className="border border-slate-300 p-2 font-black">LİG / KLASMAN</th>
                                            <th className="border border-slate-300 p-2 font-black">EV SAHİBİ TAKIM</th>
                                            {bultenTab === 'sonuc' && <th className="border border-slate-300 p-2 font-black text-center bg-blue-100">EV SKOR</th>}
                                            <th className="border border-slate-300 p-2 font-black">MİSAFİR TAKIM</th>
                                            {bultenTab === 'sonuc' && <th className="border border-slate-300 p-2 font-black text-center bg-blue-100">MİS. SKOR</th>}
                                            <th className="border border-slate-300 p-2 font-black">SAHA KOMİSERİ ADI</th>
                                            <th className="border border-slate-300 p-2 font-black">SAHA</th>
                                            {bultenTab === 'sonuc' && <th className="border border-slate-300 p-2 font-black text-center">DURUM</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {siraliBultenMaclari.map((m, idx) => {
                                            const komiser = komiserIsmiBul(m.komiser_id);
                                            let isIptal = m.mac_durumu === 'iptal_edildi';
                                            let evSkor = m.skor_girildi && m.ev_sahibi_skor !== null && m.ev_sahibi_skor !== undefined ? m.ev_sahibi_skor : '-';
                                            let misSkor = m.skor_girildi && m.misafir_skor !== null && m.misafir_skor !== undefined ? m.misafir_skor : '-';
                                            
                                            if(isIptal) { evSkor = 'İPTAL'; misSkor = 'İPTAL'; }
                                            
                                            let durum = '-';
                                            if (m.olay_durumu === 'emniyetlik_olay') durum = 'EMNİYETLİK';
                                            else if (m.olay_durumu === 'teknik_olay') durum = 'İHRAÇ VAR';
                                            else if (m.olay_durumu === 'olaysiz') durum = 'OLAYSIZ';
                                            
                                            if (m.mac_durumu === 'takimlar_cikmadi') durum = 'ÇIKMADI';
                                            else if (m.mac_durumu === 'yarida_kaldi') durum = 'YARIDA KALDI';
                                            else if (isIptal) durum = 'İPTAL';

                                            const gunRengi = getGunRengi(m.tarih);
                                            const gunIsmi = getGunIsmi(m.tarih);

                                            return (
                                                <tr key={idx} className={`border-b border-slate-300 ${(() => { 
                                                    if (!m.tarih) return 'bg-white text-slate-800 font-bold'; 
                                                    try { 
                                                        let dStr = String(m.tarih).trim(); 
                                                        let y = 0, mn = 0, dNum = 0; 
                                                        if (dStr.includes('.')) { const p = dStr.split('.'); if (p.length === 3) { dNum = Number(p[0]); mn = Number(p[1]) - 1; y = Number(p[2]); } else { dNum = Number(p[0]); mn = Number(p[1]) - 1; y = new Date().getFullYear(); } } 
                                                        else if (dStr.includes('-')) { const p = dStr.split('-'); if (p.length === 3) { if (p[0].length === 4) { y = Number(p[0]); mn = Number(p[1]) - 1; dNum = Number(p[2]); } else { dNum = Number(p[0]); mn = Number(p[1]) - 1; y = Number(p[2]); } } else { dNum = Number(p[0]); mn = Number(p[1]) - 1; y = new Date().getFullYear(); } } 
                                                        
                                                        if (!y) return 'bg-white text-slate-800 font-bold'; 
                                                        const day = new Date(y, mn, dNum).getDay(); 
                                                        
                                                        // 🔥 ARKA PLANLAR BEMBEYAZ, SADECE YAZILAR RENKLİ 🔥
                                                        if (day === 0) return "bg-white text-red-600 font-bold";      // Pazar
                                                        if (day === 1) return "bg-white text-emerald-600 font-bold";  // Pazartesi (Yeşil)
                                                        if (day === 2) return "bg-white text-cyan-600 font-bold";     // Salı (Turkuaz)
                                                        if (day === 3) return "bg-white text-orange-500 font-bold";   // Çarşamba (Turuncu)
                                                        if (day === 4) return "bg-white text-purple-600 font-bold";   // Perşembe (Mor)
                                                        if (day === 5) return "bg-white text-pink-600 font-bold";     // Cuma (Pembe)
                                                        if (day === 6) return "bg-white text-black font-black";       // Cumartesi (Siyah)
                                                        
                                                        return 'bg-white text-slate-800 font-bold'; 
                                                    } catch(e) { return 'bg-white text-slate-800 font-bold'; } 
                                                })()}`}>
                                                    <td className="border border-slate-300 p-2 text-center font-mono text-slate-500">{formatMacKodu(m.mac_kodu)}</td>
                                                    <td className={`border border-slate-300 p-2 text-center ${gunRengi}`}>{guvenliTarih(m.tarih)}<br/><span className="text-[9px] opacity-70">{gunIsmi}</span></td>
                                                    <td className="border border-slate-300 p-2 text-center font-bold text-slate-700">{guvenliSaat(m.saat)}</td>
                                                    <td className="border border-slate-300 p-2 font-bold text-slate-700 text-[10px]">{m.kategori_adi}</td>
                                                    <td className="border border-slate-300 p-2 font-black uppercase text-slate-800">{m.ev_sahibi}</td>
                                                    {bultenTab === 'sonuc' && <td className={`border border-slate-300 p-2 text-center font-black text-lg ${isIptal ? 'text-red-500' : 'text-blue-700 bg-blue-50/50'}`}>{evSkor}</td>}
                                                    <td className="border border-slate-300 p-2 font-black uppercase text-slate-800">{m.misafir_takim}</td>
                                                    {bultenTab === 'sonuc' && <td className={`border border-slate-300 p-2 text-center font-black text-lg ${isIptal ? 'text-red-500' : 'text-blue-700 bg-blue-50/50'}`}>{misSkor}</td>}
                                                    <td className="border border-slate-300 p-2 font-bold uppercase text-[10px] text-slate-600">{komiser}</td>
                                                    <td className="border border-slate-300 p-2 font-medium truncate max-w-[120px] text-slate-600">{m.saha}</td>
                                                    {bultenTab === 'sonuc' && <td className={`border border-slate-300 p-2 text-center font-black text-[9px] ${isIptal ? 'text-red-600' : (durum === 'EMNİYETLİK' ? 'text-red-600' : (durum==='OLAYSIZ' ? 'text-green-600' : 'text-amber-600'))}`}>{durum}</td>}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* 🔥 SİSTEM YÖNETİMİ MODALI 🔥 */}
        {sistemYonetimModalAcik && (
            <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm tff-no-print">
                <div className="bg-slate-900 border-2 border-indigo-500 rounded-2xl w-full max-w-4xl overflow-hidden flex flex-col shadow-2xl animate-fade-in-down">
                    <div className="bg-indigo-900/50 p-4 border-b border-indigo-500/50 flex justify-between items-center">
                        <h2 className="text-xl font-black text-indigo-400 tracking-widest uppercase flex items-center gap-2"><span className="text-2xl">⚙️</span> SİSTEM YÖNETİMİ VE MANUEL EKLEMELER</h2>
                        <button onClick={() => setSistemYonetimModalAcik(false)} className="text-slate-400 hover:text-white font-bold text-xl">✕</button>
                    </div>
                    
                    <div className="flex bg-slate-800 border-b border-slate-700 flex-wrap">
                        <button onClick={() => setSistemTab('komiser_ekle')} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'komiser_ekle' ? 'bg-indigo-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>👨‍✈️ KOMİSER EKLE</button>
                        <button onClick={() => setSistemTab('nevi_duzelt')} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'nevi_duzelt' ? 'bg-amber-600 text-white border-b-4 border-white' : 'text-amber-400 hover:text-amber-300'}`}>🔧 NEVİ DÜZELT</button>
                        <button onClick={() => setSistemTab('mac_sil')} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'mac_sil' ? 'bg-red-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>🗑️ MAÇ SİL</button>
                        <button onClick={() => { setSistemTab('mac_ekle'); setManuelMacKodu(otomatikMacKoduBul()); }} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'mac_ekle' ? 'bg-indigo-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>🏟️ MAÇ EKLE</button>
                        <button onClick={() => setSistemTab('statu_ekle')} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'statu_ekle' ? 'bg-indigo-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>📝 STATÜLER</button>
                        <button onClick={() => setSistemTab('talimat_ekle')} className={`flex-1 min-w-[115px] py-4 font-black uppercase tracking-widest text-[10px] sm:text-xs transition-colors ${sistemTab === 'talimat_ekle' ? 'bg-indigo-600 text-white border-b-4 border-white' : 'text-slate-400 hover:text-slate-200'}`}>📜 ESASLAR</button>
                    </div>

                    <div className="p-6 md:p-8 overflow-y-auto max-h-[75vh] custom-scrollbar bg-[#0f172a]">

                        {sistemTab === 'nevi_duzelt' && (() => {
                            const havuz = neviHavuzunuGetir();
                            const mevcutNevilerMap = new Map<string, number>();
                            havuz.forEach((m: any) => {
                                const kat = turkceBuyukHarf(m?.kategori_adi || '').trim();
                                if (kat) mevcutNevilerMap.set(kat, (mevcutNevilerMap.get(kat) || 0) + 1);
                            });
                            const mevcutNevilerSirali = Array.from(mevcutNevilerMap.entries()).sort((a, b) => a[0].localeCompare(b[0], 'tr-TR'));
                            const onizlemeEslesenler = kistasEslesenMaclariBul();
                            const ilOnEk = (aktifAdmin?.sehir || 'izmir') === 'kocaeli' ? 'KOCAELİ' : 'İZMİR';
                            const hazirSablonlar = [
                                `${ilOnEk} U11 LİGİ`, `${ilOnEk} U12 LİGİ`, `${ilOnEk} U13 LİGİ`, `${ilOnEk} U14 LİGİ`,
                                `${ilOnEk} U15 LİGİ`, `${ilOnEk} U16 LİGİ`, `${ilOnEk} U17 LİGİ`, `${ilOnEk} U19 LİGİ`,
                                `SÜPER AMATÖR`, `1. AMATÖR`, `2. AMATÖR`,
                                `TFF U14 GELİŞİM LİGİ`, `TFF U15 GELİŞİM LİGİ`, `TFF U16 GELİŞİM LİGİ`, `TFF U17 GELİŞİM LİGİ`, `TFF U19 GELİŞİM LİGİ`
                            ];

                            return (
                                <div className="space-y-6">
                                    {/* KAPSAM SEÇİCİ */}
                                    <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                        <div>
                                            <h3 className="text-amber-400 font-black text-sm uppercase tracking-widest">Kapsam Seçimi</h3>
                                            <p className="text-slate-400 text-xs mt-0.5">Tebellüğlü veya tebellüğsüz tüm maçları günceller, TFF liglerine dokunmaz.</p>
                                        </div>
                                        <div className="flex gap-2 w-full sm:w-auto">
                                            <button type="button" onClick={() => setNeviKapsam('aktif_hafta')} className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-black tracking-wider border transition-colors ${neviKapsam === 'aktif_hafta' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-slate-400 border-slate-700'}`}>
                                                📅 {goruntulenenHafta}. HAFTA ({(haftalikGruplar[goruntulenenHafta || 0] || []).length})
                                            </button>
                                            <button type="button" onClick={() => setNeviKapsam('tum_sezon')} className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs font-black tracking-wider border transition-colors ${neviKapsam === 'tum_sezon' ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 text-slate-400 border-slate-700'}`}>
                                                🗂️ TÜM SEZON ({sezonlukMaclar.length})
                                            </button>
                                        </div>
                                    </div>

                                    {/* 1. TEK TIKLA AKILLI YEREL LİG TAMİRİ */}
                                    <div className="bg-emerald-950/30 border-2 border-emerald-600/60 p-4 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                        <div>
                                            <h4 className="text-emerald-400 font-black text-xs md:text-sm uppercase tracking-wider flex items-center gap-2">
                                                <span className="text-lg">🤖</span> TEK TIKLA AKILLI TAMİR (U14, U17, U18, U19 ➔ {ilOnEk} U... LİGİ)
                                            </h4>
                                            <p className="text-slate-300 text-xs mt-1">
                                                Excel&apos;den düz <b>O14, O17, U14, U17, U19</b> şeklinde girilmiş yerel ligleri otomatik tespit edip başına <b>{ilOnEk}</b> ve sonuna <b>LİGİ</b> ekler. İçinde <b>TFF / GELİŞİM</b> geçen maçlara kesinlikle dokunmaz.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={neviGuncelleniyor}
                                            onClick={otomatikDuzYerelLigleriTamirEt}
                                            className="w-full md:w-auto shrink-0 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black px-5 py-3 rounded-lg text-xs tracking-widest uppercase shadow-lg transition-transform active:scale-95"
                                        >
                                            ⚡ DÜZ YAZILANLARI OTOMATİK DÜZELT
                                        </button>
                                    </div>

                                    {/* 2. KISTAS VEREREK ÖZEL TOPLU DEĞİŞTİRME */}
                                    <form onSubmit={kistasliNeviGuncelleSubmit} className="bg-slate-900 border border-amber-500/50 p-5 rounded-xl space-y-4 shadow-lg">
                                        <h4 className="text-amber-400 font-black text-sm uppercase tracking-widest border-b border-slate-800 pb-2">
                                            🎯 KISTAS VEREREK TOPLU LİG NEVİSİ DEĞİŞTİR
                                        </h4>

                                        <div>
                                            <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1.5">
                                                1. Sistemdeki Mevcut Hatalı Neviyi Seçin (Tıklayınca Kıstasa Dolur)
                                            </label>
                                            <select
                                                value=""
                                                onChange={(e) => {
                                                    if (!e.target.value) return;
                                                    setEskiNeviKistas(e.target.value);
                                                    setNeviEslesmeTipi('tam');
                                                    const otomatikOneri = yerelNeviStandartlastir(e.target.value, aktifAdmin?.sehir || 'izmir');
                                                    if (otomatikOneri && otomatikOneri !== e.target.value) {
                                                        setYeniNeviDeger(otomatikOneri);
                                                    }
                                                }}
                                                className="w-full bg-slate-950 border border-slate-700 text-white font-bold px-3 py-2.5 rounded-lg text-xs cursor-pointer focus:border-amber-500 focus:outline-none"
                                            >
                                                <option value="">-- Mevcut Lig Nevileri Listesinden Seç ({mevcutNevilerSirali.length} farklı kayıt) --</option>
                                                {mevcutNevilerSirali.map(([katAdi, adet], idx) => (
                                                    <option key={`mevcut-kat-${idx}`} value={katAdi}>
                                                        {katAdi} ({adet} Maç)
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            <div className="md:col-span-2">
                                                <label className="block text-[11px] font-bold text-red-400 uppercase mb-1">2. Eski (Hatalı) Nevi Kıstası</label>
                                                <input
                                                    type="text"
                                                    value={eskiNeviKistas}
                                                    onChange={(e) => setEskiNeviKistas(turkceBuyukHarf(e.target.value))}
                                                    placeholder="Örn: O14 veya U19..."
                                                    className="w-full bg-slate-950 border border-slate-700 text-white font-black uppercase px-3 py-2.5 rounded-lg text-sm focus:border-amber-500 focus:outline-none"
                                                    required
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Eşleşme Kıstası</label>
                                                <select
                                                    value={neviEslesmeTipi}
                                                    onChange={(e) => setNeviEslesmeTipi(e.target.value as 'tam' | 'iceren')}
                                                    className="w-full bg-slate-950 border border-slate-700 text-white font-bold px-3 py-2.5 rounded-lg text-xs cursor-pointer h-[42px]"
                                                >
                                                    <option value="tam">Birebir Aynı Olanlar (Güvenli)</option>
                                                    <option value="iceren">İçinde Geçenler (TFF Hariç)</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-bold text-emerald-400 uppercase mb-1">3. Yeni (Doğru) Standart Lig Nevisi</label>
                                            <input
                                                type="text"
                                                value={yeniNeviDeger}
                                                onChange={(e) => setYeniNeviDeger(turkceBuyukHarf(e.target.value))}
                                                placeholder={`Örn: ${ilOnEk} U14 LİGİ`}
                                                className="w-full bg-slate-950 border border-emerald-600/60 text-emerald-300 font-black uppercase px-3 py-2.5 rounded-lg text-sm focus:border-emerald-400 focus:outline-none"
                                                required
                                            />
                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                {hazirSablonlar.map((sablon, sIdx) => (
                                                    <button
                                                        key={`sablon-chip-${sIdx}`}
                                                        type="button"
                                                        onClick={() => setYeniNeviDeger(sablon)}
                                                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 px-2.5 py-1 rounded text-[10px] font-bold transition-colors"
                                                    >
                                                        {sablon}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
                                            <input
                                                type="checkbox"
                                                checked={neviTebellugSifirla}
                                                onChange={(e) => setNeviTebellugSifirla(e.target.checked)}
                                                className="w-4 h-4 rounded accent-amber-500"
                                            />
                                            <span>Komiserlerin tebellüğ onayını da sıfırla <span className="text-slate-500">(İşaretlenmezse tebellüğlü ve tebellüğsüz mevcut durumları aynen korunur)</span></span>
                                        </label>

                                        {eskiNeviKistas.trim() !== '' && (
                                            <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg text-xs flex justify-between items-center">
                                                <span className="text-slate-400 font-bold">Kıstasa Uyan Maç Sayısı:</span>
                                                <span className={`font-black px-3 py-1 rounded ${onizlemeEslesenler.length > 0 ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-500'}`}>
                                                    {onizlemeEslesenler.length} MAÇ BULUNDU
                                                </span>
                                            </div>
                                        )}

                                        <button
                                            type="submit"
                                            disabled={neviGuncelleniyor || onizlemeEslesenler.length === 0}
                                            className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-black py-3.5 rounded-lg uppercase tracking-widest text-xs shadow-lg transition-colors"
                                        >
                                            {neviGuncelleniyor ? '⚙️ GÜNCELLENİYOR...' : `💾 SEÇİLİ ${onizlemeEslesenler.length} MAÇIN NEVİSİNİ GÜNCELLE`}
                                        </button>
                                    </form>
                                </div>
                            );
                        })()}

                        
                        {sistemTab === 'talimat_ekle' && (
                            <div className="space-y-6">
                                <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl">
                                    <h3 className="text-emerald-400 font-bold mb-1">Genel Usul ve Esaslar (Anayasa)</h3>
                                    <p className="text-slate-300 text-xs">Saha komiserlerinin mobil uygulamada "STATÜLER" bölümünde göreceği ana kuralları (PDF özetlerini) buradan güncelleyebilirsiniz.</p>
                                </div>
                                <form onSubmit={talimatKaydetSubmit} className="space-y-5">
                                    <div>
                                        <textarea 
                                            value={genelTalimat} 
                                            onChange={(e) => setGenelTalimat(e.target.value)} 
                                            className="w-full bg-slate-900 border border-slate-600 text-white text-xs md:text-sm px-4 py-3 rounded-lg focus:border-indigo-500 focus:outline-none min-h-[350px] font-sans leading-relaxed whitespace-pre-wrap" 
                                            placeholder="TFF Genel Usul ve Esasları buraya yapıştırın..." 
                                            required 
                                        />
                                    </div>
                                    <button type="submit" disabled={talimatKaydediliyor} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-4 rounded-lg uppercase tracking-widest flex items-center justify-center gap-2 transition-colors shadow-lg">
                                        {talimatKaydediliyor ? '⚙️ YAYINLANIYOR...' : '🚀 TÜM SAHAYA YAYINLA'}
                                    </button>
                                </form>
                            </div>
                        )}

                        {sistemTab === 'statu_ekle' && (
                            <div className="space-y-6">
                                
                                {/* 🔥 GEÇİCİ OTOMATİK KURULUM BUTONU (GELİŞİM VE AMATÖR BİR ARADA) 🔥 */}
                                {/* 🔥 YENİ 17 LİGLİK OTOMATİK KURULUM BUTONU 🔥 */}
                                <button 
                                    onClick={async () => {
                                        if(!window.confirm("DİKKAT! Eski tüm Amatör ve Gelişim statüleri silinip, güncel 17 Lig orijinal verileriyle yüklenecektir. Onaylıyor musunuz?")) return;
                                        try {
                                            // Önce hem Gelişim hem Amatör eski kayıtları temizle
                                            await supabase.from('lig_statuleri').delete().neq('id', 0);

                                            // Yeni Ligler ve kuralları (PDF + EXCEL)
                                            const yeniStatuler = [
                                                // --- YEREL AMATÖR LİGLER ---
                                                { kategori_anahtar: "P.G.L", baslik: "P.G.L. MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "4 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "2 X 15 DK.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU", yas_siniri: "2006 VE DAHA SONRA DOĞUMLU 5 FUTBOLCU ESAME LİSTESİNE YAZILIR. 3 KİŞİ İLK 11'E YAZILIR VE 1. DEVRE OYNAMA ZORUNLULUĞU VAR. EN KÜÇÜK 2011'LİLER OYNAR\n\n2006 ÖNCESİ 5 OYUNCU ESAME LİSTESİNE YAZILIR. 3 OYUNCU İLK 11'E YAZILMAK ZORUNDA\n\n2012 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "YOK" },
                                                { kategori_anahtar: "SÜPER AMATÖR", baslik: "SÜPER AMATÖR LİG MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "2 X 15 DK.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU", yas_siniri: "2006 VE DAHA SONRA DOĞUMLU 5 FUTBOLCU ESAME LİSTESİNE YAZILIR. 3 KİŞİ İLK 11'E YAZILIR VE 1. DEVRE OYNAMA ZORUNLULUĞU VAR. EN KÜÇÜK 2011'LİLER OYNAR\n\n2006 ÖNCESİ 5 OYUNCU ESAME LİSTESİNE YAZILIR. 3 OYUNCU İLK 11'E YAZILMAK ZORUNDA\n\n2012 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "YOK" },
                                                { kategori_anahtar: "1. AMATÖR", baslik: "1. AMATÖR LİG MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "2 X 15 DK.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU", yas_siniri: "2001-2011 DOĞUMLU FUTBOLCULAR OYNAR.\n\n2000 VE DAHA ÖNCE DOĞAN 5 OYUNCU OYNAYABİLİR", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "2. AMATÖR", baslik: "2. AMATÖR LİG MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "2 X 15 DK.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU", yas_siniri: "2005-2012 DOĞUMLU FUTBOLCULAR OYNAR.\n\n2004 VE DAHA ÖNCE DOĞAN 5 OYUNCU OYNAYABİLİR\n\n2013 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U19", baslik: "U-19 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "2 X 15 DK.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ", yas_siniri: "2008 2009 2010 DOĞUMLU FUTBOLCULAR OYNAR\n\n2011 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U17", baslik: "U-17 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 40 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK DİREK PENALTI ATIŞLARINA GEÇİLİR. (final müsabakası hariç)", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ", yas_siniri: "2010 2011 2012 DOĞUMLU FUTBOLCULAR OYNAR\n\n2013 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U15", baslik: "U-15 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 35 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM", gozlemci: "YOK", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK DİREK PENALTI ATIŞLARINA GEÇİLİR. (final müsabakası hariç)", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ", yas_siniri: "2012 2013 DOĞUMLU FUTBOLCULAR OYNAR\n\n2014 LÜ 3 OYUNCU YAZILABİLİR\n\n2015 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U14", baslik: "U-14 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 35 DK.", devre_arasi: "15 DK.", hakem: "1 HAKEM", gozlemci: "YOK", top: "5 NUMARA", saha_olcusu: "NORMAL/ 45 X 90", beraberlik: "UZATMA YOK DİREK PENALTI ATIŞLARINA GEÇİLİR. (final müsabakası hariç)", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ", yas_siniri: "2013 2014 DOĞUMLU FUTBOLCULAR OYNAR\n\n2015 Lİ 3 OYUNCU YAZILABİLİR\n\n2016 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U13", baslik: "U-13 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 35 DK.", devre_arasi: "15 DK.", hakem: "1 HAKEM", gozlemci: "YOK", top: "4 NUMARA", saha_olcusu: "NORMAL/ 45 X 90", beraberlik: "UZATMA YOK DİREK PENALTI ATIŞLARINA GEÇİLİR.", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ", yas_siniri: "2014 2015 DOĞUMLU FUTBOLCULAR OYNAR\n\n2016 LI 3 OYUNCU YAZILABİLİR\n\n2017 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U12", baslik: "U-12 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 25 DK.", devre_arasi: "10 DK.", hakem: "1 HAKEM", gozlemci: "YOK", top: "4 NUMARA", saha_olcusu: "YARIM SAHA 1/2", beraberlik: "UZATMA YOK PUANLAMA UYGULANMAZ.", oyuncu_sayisi: "8", yedek_oyuncu_sayisi: "8", en_az_oyuncu_sahaya_cikis: "7", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "8 OYUNCU 4 DEĞİŞİKLİK ZORUNLU", yas_siniri: "2015 2016 DOĞUMLU FUTBOLCULAR OYNAR\n\n2017 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U11", baslik: "U-11 YEREL LİGİ MÜSABAKA BİLGİLERİ", sure: "2 X 25 DK.", devre_arasi: "10 DK.", hakem: "1 HAKEM", gozlemci: "YOK", top: "4 NUMARA", saha_olcusu: "YARIM SAHA 1/2", beraberlik: "UZATMA YOK PUANLAMA UYGULANMAZ.", oyuncu_sayisi: "8", yedek_oyuncu_sayisi: "8", en_az_oyuncu_sahaya_cikis: "7", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ HER İKİ TAKIM EŞİT SAYIDA DEĞİŞİKLİK YAPABİLİR.", degisiklik: "8 OYUNCU 4 DEĞİŞİKLİK ZORUNLU", yas_siniri: "2016 2017 DOĞUMLU FUTBOLCULAR OYNAR\n\n2018 VE DAHA KÜÇÜKLER OYNAYAMAZ.", yabanci_oyuncu: "EN FAZLA 2" },
                                                // --- GELİŞİM LİGLERİ (TFF KİTAPÇIĞI) ---
                                                { kategori_anahtar: "U19 GELİŞİM", baslik: "TFF U19 GELİŞİM LİGİ BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "4 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK (FİNAL HARİÇ)", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU (İlk 11 harici 5 oyuncu dahil edilebilir)", yas_siniri: "1.1.2008 ve 31.12.2011 arası doğumlular.\n\n2007'li kaleci dahil en fazla 3 oyuncu kontenjan olarak 21 kişilik kadroya yazılabilir.", yabanci_oyuncu: "EN FAZLA 3" },
                                                { kategori_anahtar: "U17 GELİŞİM", baslik: "TFF U17 GELİŞİM LİGİ BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "4 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK (FİNAL HARİÇ)", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU (İlk 11 harici 5 oyuncu dahil edilebilir)", yas_siniri: "1.1.2010 ve sonrasında doğmuş futbolcular yer alabilir.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U16 GELİŞİM", baslik: "TFF U16 GELİŞİM LİGİ BİLGİLERİ", sure: "2 X 40 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM", gozlemci: "YOK", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU (İlk 11 harici 5 oyuncu dahil edilebilir)", yas_siniri: "1.1.2011 ve sonrasında doğmuş futbolcular yer alabilir.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U15 GELİŞİM", baslik: "TFF U15 GELİŞİM LİGİ BİLGİLERİ", sure: "2 X 40 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM", gozlemci: "YOK", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ (En az 5 oyuncu değişikliği zorunludur. Yedeklerin asgari 20 dk oynaması zorunludur)", yas_siniri: "1.1.2012 ve sonrasında doğmuş futbolcular.\n\nİstisna: 1.10.2011 ile 31.12.2011 arası doğmuş en fazla 2 futbolcu.", yabanci_oyuncu: "EN FAZLA 2" },
                                                { kategori_anahtar: "U14 GELİŞİM", baslik: "TFF U14 GELİŞİM LİGİ BİLGİLERİ", sure: "2 X 35 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM", gozlemci: "YOK", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "SINIRSIZ (En az 5 oyuncu değişikliği zorunludur. Yedeklerin asgari 20 dk oynaması zorunludur)", yas_siniri: "1.1.2013 ve sonrasında doğmuş futbolcular.\n\nİstisna: 1.10.2012 ile 31.12.2012 arası doğmuş en fazla 2 futbolcu.", yabanci_oyuncu: "EN FAZLA 2" },
                                                // --- KADINLAR LİGİ ---
                                                { kategori_anahtar: "KADIN", baslik: "TFF KADIN LİGLERİ MÜSABAKA BİLGİLERİ", sure: "2 X 45 DK.", devre_arasi: "15 DK.", hakem: "3 HAKEM 1 GÖZLEMCİ", gozlemci: "VAR", top: "5 NUMARA", saha_olcusu: "NORMAL", beraberlik: "UZATMA YOK", oyuncu_sayisi: "11", yedek_oyuncu_sayisi: "10", en_az_oyuncu_sahaya_cikis: "9", en_az_oyuncu_tatil: "6", degisiklik_uygulamasi: "3 DEFADA DEVRE ARASI HARİÇ", degisiklik: "5 OYUNCU", yas_siniri: "Lige Özgü Talimatlara Bakınız.", yabanci_oyuncu: "BELİRSİZ" }
                                            ];

                                            const { error } = await supabase.from('lig_statuleri').insert(yeniStatuler);
                                            if (error) throw error;
                                            
                                            alert("✅ BAŞARILI! Tüm eski statüler silindi. Yerel Amatör, Kadınlar ve TFF Gelişim Ligleri kurallarıyla birlikte sisteme yüklendi.");
                                            window.location.reload();
                                        } catch (err: any) { alert("Hata: " + err.message); }
                                    }}
                                    className="w-full bg-red-600 hover:bg-red-500 text-white font-black py-4 rounded-lg uppercase tracking-widest shadow-lg flex items-center justify-center gap-2 mb-6"
                                >
                                    <span className="text-xl">⚠️</span> EXCEL VE PDF'DEKİ 17 LİGİ OTOMATİK YÜKLE
                                </button>

                                <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl flex justify-between items-start">
                                    <div>
                                        <h3 className="text-emerald-400 font-bold mb-1">Müsabaka Statü ve Kural Zekası</h3>
                                        <p className="text-slate-300 text-xs">Saha komiserlerinin mobil cihazlarında göreceği statüleri buradan yönetebilirsiniz.</p>
                                    </div>
                                    <button onClick={() => setStatuForm({ id: null, kategori_anahtar: '', baslik: '', yas_siniri: '', sure: '', devre_arasi: '', top: '', degisiklik: '', beraberlik: '', hakem: '', oyuncu_sayisi: '', yedek_oyuncu_sayisi: '', degisiklik_uygulamasi: '', saha_olcusu: '', en_az_oyuncu_sahaya_cikis: '', en_az_oyuncu_tatil: '', yabanci_oyuncu: '', gozlemci: '' })} className="bg-emerald-600 text-white text-[10px] sm:text-xs px-3 py-1.5 rounded font-bold hover:bg-emerald-50 transition-colors shadow-md">+ YENİ STATÜ GİR</button>
                                </div>
                                
                                <form onSubmit={statuKaydetSubmit} className="bg-slate-900 border border-indigo-500/50 p-5 rounded-xl space-y-6 shadow-lg relative overflow-hidden">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500"></div>
                                    
                                    <div className="bg-indigo-950/30 p-3 rounded border border-indigo-900/50">
                                        <h4 className="text-indigo-400 font-black text-sm uppercase mb-3 border-b border-indigo-900/50 pb-2">1. LİG VE BAŞLIK TANIMI</h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Kategori / Lig Anahtarı</label><input type="text" value={statuForm.kategori_anahtar} onChange={e => setStatuForm({...statuForm, kategori_anahtar: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:border-indigo-500 focus:outline-none" required placeholder="Örn: İZMİR U14 LİGİ" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Pencere Başlığı</label><input type="text" value={statuForm.baslik} onChange={e => setStatuForm({...statuForm, baslik: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:border-indigo-500 focus:outline-none" required placeholder="Örn: İZMİR U14 LİGİ MÜSABAKA BİLGİLERİ" /></div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-800/50 p-3 rounded border border-slate-700/50">
                                        <h4 className="text-emerald-400 font-black text-sm uppercase mb-3 border-b border-slate-700/50 pb-2">2. OYUNCU VE KADRO SAYILARI</h4>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Oyuncu Sayısı</label><input type="text" value={statuForm.oyuncu_sayisi} onChange={e => setStatuForm({...statuForm, oyuncu_sayisi: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 11 veya 8" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Yedek Oyuncu Sayısı</label><input type="text" value={statuForm.yedek_oyuncu_sayisi} onChange={e => setStatuForm({...statuForm, yedek_oyuncu_sayisi: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 10 veya 8" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Sahaya Çıkış En Az Oyuncu</label><input type="text" value={statuForm.en_az_oyuncu_sahaya_cikis} onChange={e => setStatuForm({...statuForm, en_az_oyuncu_sahaya_cikis: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 9 veya 7" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tatil Olacak En Az Oyuncu</label><input type="text" value={statuForm.en_az_oyuncu_tatil} onChange={e => setStatuForm({...statuForm, en_az_oyuncu_tatil: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 6" /></div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-800/50 p-3 rounded border border-slate-700/50">
                                        <h4 className="text-amber-400 font-black text-sm uppercase mb-3 border-b border-slate-700/50 pb-2">3. DEĞİŞİKLİK VE YAŞ KURALLARI</h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Değişiklik Uygulamaları (Ne Zaman?)</label><textarea value={statuForm.degisiklik_uygulamasi} onChange={e => setStatuForm({...statuForm, degisiklik_uygulamasi: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-xs px-3 py-2 rounded focus:border-indigo-500 min-h-[50px]" placeholder="Örn: 3 Defada Devre Arası Hariç" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Oyuncu Değişiklik Sayısı (Kaç Kişi?)</label><textarea value={statuForm.degisiklik} onChange={e => setStatuForm({...statuForm, degisiklik: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-xs px-3 py-2 rounded focus:border-indigo-500 min-h-[50px]" placeholder="Örn: 5 Oyuncu veya Sınırsız" /></div>
                                        </div>
                                        <div className="grid grid-cols-1 gap-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Oyuncu Yaş Aralığı (En Detaylı Kısım)</label><textarea value={statuForm.yas_siniri} onChange={e => setStatuForm({...statuForm, yas_siniri: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-xs px-3 py-2 rounded focus:border-indigo-500 min-h-[80px]" placeholder="Örn: 2006 öncesi 5 oyuncu, 2012 ve daha küçükler oynayamaz..." /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Yabancı Oyuncu Durumu</label><input type="text" value={statuForm.yabanci_oyuncu} onChange={e => setStatuForm({...statuForm, yabanci_oyuncu: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: YOK veya EN FAZLA 2" /></div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-800/50 p-3 rounded border border-slate-700/50">
                                        <h4 className="text-blue-400 font-black text-sm uppercase mb-3 border-b border-slate-700/50 pb-2">4. MAÇ BİLGİLERİ (SAHA, SÜRE, HAKEM)</h4>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Müsabaka Süresi</label><input type="text" value={statuForm.sure} onChange={e => setStatuForm({...statuForm, sure: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 2 x 45 Dk." /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Devre Süresi</label><input type="text" value={statuForm.devre_arasi} onChange={e => setStatuForm({...statuForm, devre_arasi: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 15 Dk." /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Hakem Sayısı</label><input type="text" value={statuForm.hakem} onChange={e => setStatuForm({...statuForm, hakem: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 3 HAKEM" /></div>
                                            <div><label className="block text-[10px] font-bold text-emerald-400 uppercase mb-1">Gözlemci Durumu</label><select value={statuForm.gozlemci || ''} onChange={e => setStatuForm({...statuForm, gozlemci: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500 font-bold cursor-pointer"><option value="">-- Seçiniz --</option><option value="VAR">VAR</option><option value="YOK">YOK</option></select></div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Top</label><input type="text" value={statuForm.top} onChange={e => setStatuForm({...statuForm, top: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: 5 NUMARA" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Saha Ölçüsü</label><input type="text" value={statuForm.saha_olcusu} onChange={e => setStatuForm({...statuForm, saha_olcusu: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: NORMAL veya YARIM SAHA 1/2" /></div>
                                            <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Uzatma Süresi / Penaltı</label><input type="text" value={statuForm.beraberlik} onChange={e => setStatuForm({...statuForm, beraberlik: e.target.value})} className="w-full bg-slate-950 border border-slate-700 text-white text-sm px-3 py-2 rounded focus:border-indigo-500" placeholder="Örn: UZATMA YOK DİREK PENALTI" /></div>
                                        </div>
                                    </div>

                                    <div className="pt-2"><button type="submit" disabled={statuKaydediliyor} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-4 rounded-lg uppercase tracking-widest flex items-center justify-center gap-2 transition-colors shadow-lg">{statuKaydediliyor ? '⚙️ KAYDEDİLİYOR...' : (statuForm.id ? '💾 ŞABLONU GÜNCELLE' : '✅ YENİ LİG ŞABLONUNU SİSTEME EKLE')}</button></div>
                                </form>

                                <div className="mt-6 border-t border-slate-700 pt-6">
                                    <h4 className="text-slate-400 font-bold mb-3 uppercase tracking-widest text-xs">Sistemdeki Aktif Statüler ({tumStatuler.length})</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2">
                                        {tumStatuler.length === 0 ? (
                                            <div className="col-span-1 md:col-span-2 text-center text-slate-500 text-xs italic bg-slate-800/50 p-4 rounded-lg border border-slate-700">Sistemde henüz kayıtlı bir statü bulunmuyor.</div>
                                        ) : (
                                            tumStatuler.sort((a,b) => String(a?.kategori_anahtar || '').localeCompare(String(b?.kategori_anahtar || ''), 'tr-TR')).map((st, i) => (
                                                <div key={i} className="bg-slate-950 border border-slate-700 rounded-lg p-3 flex justify-between items-start hover:border-indigo-500/50 transition-colors">
                                                    <div>
                                                        <div className="text-indigo-400 font-black text-sm mb-1">{st.kategori_anahtar}</div>
                                                        <div className="text-[10px] text-slate-400 line-clamp-1">{st.baslik} | Süre: {st.sure || '-'} | Devre: {st.devre_arasi || '-'}</div>
                                                    </div>
                                                    <div className="flex flex-col gap-2 shrink-0 ml-2">
                                                        <button onClick={() => setStatuForm(st)} className="bg-slate-800 hover:bg-slate-700 text-blue-400 px-3 py-1 rounded text-[10px] font-bold transition-colors border border-slate-600 shadow-sm">DÜZENLE</button>
                                                        <button onClick={() => statuSil(st.id)} className="bg-slate-800 hover:bg-red-900/50 text-red-500 px-3 py-1 rounded text-[10px] font-bold transition-colors border border-slate-600 shadow-sm">SİL</button>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {sistemTab === 'komiser_ekle' && (
                            <div className="space-y-6">
                                <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl">
                                    <p className="text-slate-300 text-sm font-medium">Sisteme yeni atanan saha komiserini veya stajyeri buradan ekleyebilirsiniz.</p>
                                </div>
                                <form onSubmit={komiserEkle} className="space-y-5">
                                    <div><label className="block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-2">Komiser Adı Soyadı</label><input type="text" value={yeniPersonelAd} onChange={(e) => setYeniPersonelAd(e.target.value)} placeholder="Örn: ZÜBEYDE GÜRTEKİN" className="w-full bg-slate-900 border border-slate-600 text-white font-bold uppercase px-4 py-3 rounded-lg focus:border-indigo-500 focus:outline-none" required /></div>
                                    <div><label className="block text-xs font-bold text-indigo-400 uppercase tracking-widest mb-2">Sicil / Plaka Numarası</label><input type="text" value={yeniPersonelSicil} onChange={(e) => setYeniPersonelSicil(e.target.value)} placeholder="Örn: 35262790" className="w-full bg-slate-900 border border-slate-600 text-white font-bold font-mono tracking-widest px-4 py-3 rounded-lg focus:border-indigo-500 focus:outline-none" required /></div>
                                    <div className="pt-4"><button type="submit" disabled={personelEkleniyor} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-4 rounded-lg uppercase tracking-widest shadow-lg flex items-center justify-center gap-2">{personelEkleniyor ? '⚙️ EKLENİYOR...' : '✅ SİSTEME KAYDET VE YETKİ VER'}</button></div>
                                </form>
                            </div>
                        )}

                        {sistemTab === 'mac_sil' && (
                            <div className="space-y-6">
                                <div className="bg-slate-800 border border-red-900/50 p-4 rounded-xl shadow-inner">
                                    <h3 className="text-red-400 font-bold mb-1 uppercase tracking-widest">Maç Silme Modülü</h3>
                                    <p className="text-slate-300 text-xs">Aşağıdaki kutuya sileceğiniz maçın kodunu, takım adını, saha veya komiser ismini yazarak aratın. Mükerrer veya yanlış açılmış maçları sistemden tamamen silebilirsiniz.</p>
                                </div>
                                <div>
                                    <input 
                                        type="text" 
                                        value={macSilArama} 
                                        onChange={(e) => setMacSilArama(e.target.value)} 
                                        placeholder="Silinecek maçı arat (En az 2 harf)..." 
                                        className="w-full bg-slate-900 border-2 border-red-900/50 text-white font-bold px-4 py-3 rounded-lg focus:border-red-500 focus:outline-none transition-colors" 
                                    />
                                </div>
                                
                                {macSilArama.length >= 2 && (
                                    <div className="max-h-[350px] overflow-y-auto custom-scrollbar space-y-3">
                                        {sezonlukMaclar.filter((m: any) => {
                                            const arama = macSilArama.toLocaleUpperCase('tr-TR');
                                            const kName = komiserIsmiBul(m.komiser_id).toLocaleUpperCase('tr-TR');
                                            return (
                                                String(m.mac_kodu || '').toLocaleUpperCase('tr-TR').includes(arama) ||
                                                String(m.ev_sahibi || '').toLocaleUpperCase('tr-TR').includes(arama) ||
                                                String(m.misafir_takim || '').toLocaleUpperCase('tr-TR').includes(arama) ||
                                                String(m.saha || '').toLocaleUpperCase('tr-TR').includes(arama) ||
                                                kName.includes(arama)
                                            );
                                        }).sort(siralamaFiltresi).reverse().map((mac: any) => (
                                            <div key={mac.id} className="bg-slate-950 border border-slate-700 rounded-lg p-3 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 hover:border-red-500/50 transition-colors">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                                        <span className="bg-slate-800 text-slate-300 text-[9px] font-black px-2 py-0.5 rounded border border-slate-600">KOD: {mac.mac_kodu}</span>
                                                        <span className="text-slate-400 text-[10px] font-bold uppercase">{mac.kategori_adi}</span>
                                                        <span className="text-slate-500 text-[10px] font-mono">{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</span>
                                                    </div>
                                                    <div className="text-white text-sm font-bold uppercase">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</div>
                                                    <div className="text-[10px] text-slate-400 mt-1">Saha: {mac.saha} | Komiser: <span className="text-emerald-400 font-bold">{komiserIsmiBul(mac.komiser_id)}</span></div>
                                                </div>
                                                <button 
                                                    onClick={() => tekilMacSistemdenSil(mac)}
                                                    disabled={macSiliniyorId === mac.id}
                                                    className="w-full md:w-auto bg-red-950/50 hover:bg-red-800 text-red-500 hover:text-white px-4 py-2 rounded text-xs font-black tracking-widest border border-red-900 transition-colors shrink-0"
                                                >
                                                    {macSiliniyorId === mac.id ? 'SİLİNİYOR...' : '🗑️ SİL'}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {sistemTab === 'mac_ekle' && (
                            <div className="space-y-6">
                                <form onSubmit={manuelMacEkle} className="space-y-5">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                        <div className="md:col-span-1"><label className="block text-xs font-bold text-emerald-400 uppercase tracking-widest mb-2">Maç Kodu</label><input type="text" value={manuelMacKodu} onChange={(e) => setManuelMacKodu(e.target.value)} className="w-full bg-slate-900 border border-emerald-600/50 text-emerald-400 font-black font-mono text-lg px-4 py-3 rounded-lg focus:outline-none text-center" required /></div>
                                        <div className="md:col-span-1"><label className="block text-xs font-bold text-indigo-400 uppercase mb-2">Tarih</label><input type="date" value={manuelMacTarih} onChange={(e) => setManuelMacTarih(e.target.value)} onClick={(e: any) => { try { e.target.showPicker(); } catch(err){} }} className="w-full bg-slate-900 border border-slate-600 text-white font-bold px-4 py-3 rounded-lg focus:outline-none cursor-pointer appearance-none min-h-[45px]" required /></div>
                                        <div className="md:col-span-1"><label className="block text-xs font-bold text-indigo-400 uppercase mb-2">Saat</label><input type="time" value={manuelMacSaat} onChange={(e) => setManuelMacSaat(e.target.value)} onClick={(e: any) => { try { e.target.showPicker(); } catch(err){} }} className="w-full bg-slate-900 border border-slate-600 text-white font-bold px-4 py-3 rounded-lg focus:outline-none cursor-pointer appearance-none min-h-[45px]" /></div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        <div><label className="block text-xs font-bold text-indigo-400 uppercase mb-2">Kategori</label><input type="text" value={manuelMacLig} onChange={(e) => setManuelMacLig(e.target.value)} placeholder="Örn: U18 TÜRKİYE ŞAMP." className="w-full bg-slate-900 border border-slate-600 text-white font-bold uppercase px-4 py-3 rounded-lg focus:outline-none" required /></div>
                                        <div><label className="block text-xs font-bold text-indigo-400 uppercase mb-2">Saha</label><input type="text" value={manuelMacSaha} onChange={(e) => setManuelMacSaha(e.target.value)} placeholder="Saha Adı" className="w-full bg-slate-900 border border-slate-600 text-white font-bold uppercase px-4 py-3 rounded-lg focus:outline-none" required /></div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                                        <div><label className="block text-xs font-bold text-slate-400 uppercase mb-2">Ev Sahibi</label><input type="text" value={manuelMacEv} onChange={(e) => setManuelMacEv(e.target.value)} className="w-full bg-slate-900 border border-slate-600 text-white font-bold uppercase px-4 py-3 rounded-lg focus:outline-none" required /></div>
                                        <div><label className="block text-xs font-bold text-slate-400 uppercase mb-2">Misafir Takım</label><input type="text" value={manuelMacMis} onChange={(e) => setManuelMacMis(e.target.value)} className="w-full bg-slate-900 border border-slate-600 text-white font-bold uppercase px-4 py-3 rounded-lg focus:outline-none" required /></div>
                                    </div>
                                    <button type="submit" disabled={manuelMacEkleniyor} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-lg uppercase tracking-widest">{manuelMacEkleniyor ? '⚙️ İŞLENİYOR...' : '🚀 EKSTRA MAÇI SİSTEME YÜKLE'}</button>
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}
        {/* 🔥 YENİ: TAM KAPSAMLI MAÇ KARTI GÜNCELLEME MODALI 🔥 */}
        {bilgiGuncelleAcikMac && (
            <div className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in-up">
                <div className="bg-slate-900 border-2 border-amber-500 rounded-xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl relative">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-400 to-orange-500"></div>
                    <div className="bg-slate-950 p-4 border-b border-slate-800 flex justify-between items-center shrink-0">
                        <h2 className="text-sm md:text-base font-black text-amber-400 tracking-widest uppercase flex items-center gap-2">
                            <span className="text-xl">✏️</span> MAÇ KARTINI SIFIRDAN GÜNCELLE
                        </h2>
                        <button onClick={() => setBilgiGuncelleAcikMac(null)} className="text-slate-400 hover:text-white font-bold text-2xl leading-none transition-colors">✕</button>
                    </div>
                    <form onSubmit={bilgileriGuncelleSubmit} className="p-5 md:p-6 space-y-4 overflow-y-auto custom-scrollbar">
                        <datalist id="admin-lig-onerileri">
                            {Array.from(new Set([
                                'SÜPER AMATÖR', '1. AMATÖR', '2. AMATÖR', 'BÖLGESEL AMATÖR LİG', 'P.G.L',
                                'TFF U14 GELİŞİM LİGİ', 'TFF U15 GELİŞİM LİGİ', 'TFF U16 GELİŞİM LİGİ', 'TFF U17 GELİŞİM LİGİ', 'TFF U19 GELİŞİM LİGİ',
                                'İZMİR U19 LİGİ', 'İZMİR U17 LİGİ', 'İZMİR U15 LİGİ', 'İZMİR U14 LİGİ', 'İZMİR U13 LİGİ', 'İZMİR U12 LİGİ', 'İZMİR U11 LİGİ',
                                ...sezonlukMaclar.map((m: any) => turkceBuyukHarf(m?.kategori_adi || '').trim()).filter(Boolean)
                            ])).sort((a, b) => a.localeCompare(b, 'tr-TR')).map((kat, idx) => (
                                <option key={`kat-oneri-${idx}`} value={kat} />
                            ))}
                        </datalist>
                        <datalist id="admin-takim-onerileri">
                            {Array.from(new Set([
                                ...sezonlukMaclar.map((m: any) => turkceBuyukHarf(m?.ev_sahibi || '').trim()),
                                ...sezonlukMaclar.map((m: any) => turkceBuyukHarf(m?.misafir_takim || '').trim())
                            ].filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr-TR')).map((tkm, idx) => (
                                <option key={`tkm-oneri-${idx}`} value={tkm} />
                            ))}
                        </datalist>
                        <datalist id="admin-saha-onerileri">
                            {Array.from(new Set(
                                sezonlukMaclar.map((m: any) => turkceBuyukHarf(m?.saha || '').trim()).filter(Boolean)
                            )).sort((a, b) => a.localeCompare(b, 'tr-TR')).map((sh, idx) => (
                                <option key={`sh-oneri-${idx}`} value={sh} />
                            ))}
                        </datalist>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-1">
                                <label className="block text-xs font-bold text-emerald-400 mb-1">Maç Kodu</label>
                                <input type="text" value={guncelMacKodu} onChange={e => setGuncelMacKodu(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-emerald-400 font-black font-mono px-3 py-2 rounded focus:outline-none focus:border-amber-500 text-sm text-center" required placeholder="Kod..." />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-blue-400 mb-1">Maç Nevi (Kategori / Lig)</label>
                                <input list="admin-lig-onerileri" type="text" value={guncelKategori} onChange={e => setGuncelKategori(turkceBuyukHarf(e.target.value))} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:outline-none focus:border-amber-500 text-sm" required placeholder="Örn: SÜPER AMATÖR, İZMİR U14 LİGİ..." />
                            </div>
                        </div>

                        <div className="bg-slate-800/50 border border-slate-700 p-3.5 rounded-xl space-y-3 shadow-inner">
                            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-700 pb-2">
                                <span className="text-[11px] font-black text-amber-400 tracking-wider uppercase">⚽ TAKIMLAR (EV SAHİBİ &amp; MİSAFİR)</span>
                                <button type="button" onClick={takimlariYerDegistir} className="bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black px-3 py-1.5 rounded-lg shadow transition-transform active:scale-95 flex items-center gap-1.5 tracking-wider">
                                    <span>🔄</span> EV SAHİBİ ⇄ MİSAFİR DEĞİŞTİR
                                </button>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-400 mb-1">Ev Sahibi Takım</label>
                                <input list="admin-takim-onerileri" type="text" value={guncelEvSahibi} onChange={e => setGuncelEvSahibi(turkceBuyukHarf(e.target.value))} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:outline-none focus:border-amber-500 text-sm" required placeholder="Ev sahibi takım adı..." />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-400 mb-1">Misafir Takım</label>
                                <input list="admin-takim-onerileri" type="text" value={guncelMisafir} onChange={e => setGuncelMisafir(turkceBuyukHarf(e.target.value))} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:outline-none focus:border-amber-500 text-sm" required placeholder="Misafir takım adı..." />
                            </div>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">Yeni Tarih</label>
                                <input type="date" value={guncelTarih} onChange={e => setGuncelTarih(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-white px-3 py-2 rounded focus:outline-none focus:border-amber-500 font-mono text-sm" required />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">Yeni Saat</label>
                                <input type="time" value={guncelSaat} onChange={e => setGuncelSaat(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-white px-3 py-2 rounded focus:outline-none focus:border-amber-500 font-mono text-sm" />
                            </div>
                        </div>
                        
                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Yeni Saha / Tesis</label>
                            <input list="admin-saha-onerileri" type="text" value={guncelSaha} onChange={e => setGuncelSaha(turkceBuyukHarf(e.target.value))} className="w-full bg-slate-950 border border-slate-700 text-white font-bold uppercase px-3 py-2 rounded focus:outline-none focus:border-amber-500 text-sm" required placeholder="Saha adı..." />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-400 mb-1">Atanan Saha Komiseri</label>
                            <select value={guncelKomiserId} onChange={e => setGuncelKomiserId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 text-white font-bold px-3 py-2.5 rounded focus:outline-none focus:border-amber-500 text-xs cursor-pointer">
                                <option value="">-- Komiser Atanmadı (Boş Bırak) --</option>
                                {[...tumKomiserler].sort((a: any, b: any) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map((k: any) => (
                                    <option key={`guncel-kom-${k.komiser_id}`} value={k.komiser_id}>{k.ad_soyad} ({k.komiser_id})</option>
                                ))}
                            </select>
                        </div>
                        
                        <div className="bg-amber-950/30 border border-amber-900/50 p-3 rounded-lg flex items-start gap-2">
                            <span className="text-amber-500 text-lg">💡</span>
                            <p className="text-[10px] text-amber-200/80 leading-relaxed font-bold">
                                Bu bilgileri güncellediğinizde, maçın atandığı saha komiserinin görev kartı otomatik olarak <b>kırmızıya dönecek</b> (tebellüğ iptal edilecek) ve telefonunda yeni alarm çalacaktır. Komiserin güncellenen maç kartını görüp yeniden tebellüğ etmesi zorunlu kılınır.
                            </p>
                        </div>

                        <div className="pt-2 border-t border-slate-800 flex gap-3">
                            <button type="button" onClick={() => setBilgiGuncelleAcikMac(null)} className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-lg transition-colors text-xs tracking-widest border border-slate-700">İPTAL</button>
                            <button type="submit" disabled={bilgiGuncelleniyor} className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-black py-3 rounded-lg transition-colors text-xs tracking-widest shadow-md">
                                {bilgiGuncelleniyor ? '⚙️ KAYDEDİLİYOR...' : '💾 KARTI GÜNCELLE'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* 🔥 TFF RAPORU İNDİRME / YAZDIRMA MODALI (KOMİSER EKRANI İLE BİREBİR TAM EKRAN MOBİL UYUMLU) 🔥 */}
        {tamEkranRaporMac && (
            <div className="fixed inset-0 bg-black/90 z-[9999] flex flex-col backdrop-blur-sm tff-no-print">
                <div className="bg-slate-900 p-4 border-b border-slate-700 flex justify-between items-center shrink-0 shadow-lg">
                    <h2 className="text-xs md:text-lg font-black text-white tracking-widest truncate flex-1 pr-4 uppercase">
                        📄 TFF RAPORU: {turkceBuyukHarf(tamEkranRaporMac.ev_sahibi)} <span className="font-medium text-slate-400">vs</span> {turkceBuyukHarf(tamEkranRaporMac.misafir_takim)}
                    </h2>
                    <div className="flex items-center gap-3 shrink-0">
                        <button onClick={() => tffTutanakIndir(tamEkranRaporMac, 'tam-ekran')} className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 md:px-4 md:py-2 rounded text-[10px] md:text-xs font-bold tracking-widest shadow-lg flex items-center gap-2 transition-colors">🖨️ İNDİR</button>
                        <button onClick={() => setTamEkranRaporMac(null)} className="text-slate-400 hover:text-red-500 font-bold text-2xl md:text-3xl leading-none transition-colors">✕</button>
                    </div>
                </div>
                <div className="flex-1 overflow-auto bg-slate-300 p-2 md:p-8 flex justify-center items-start custom-scrollbar">
                    <div className="shadow-2xl bg-white w-full max-w-none md:max-w-max transform origin-top mx-auto">
                        {renderTffRaporu(tamEkranRaporMac, 'tam-ekran')}
                    </div>
                </div>
            </div>
        )}

        {/* 🔥 EXCEL YÜKLEME VE 3 KATMANLI LİG GÜMRÜK MODALI 🔥 */}
        {excelModalAcik && (() => {
            const aktifSehirKodu = aktifAdmin?.sehir || (typeof window !== 'undefined' ? localStorage.getItem('aktifSehir') : '') || 'izmir';
            const { ilAdi: aktifIlAdi } = sehirBilgisiCoz(aktifSehirKodu);
            const resmiSablonlar = resmiLigSablonlariGetir(aktifSehirKodu);

            const tamUyumluList = yuklenenExcelVerisi.filter(m => m.gumruk_durumu === 'tam_uyumlu' || m.gumruk_durumu === 'manuel_onaylandi');
            const otoDuzeltilenList = yuklenenExcelVerisi.filter(m => m.gumruk_durumu === 'otomatik_duzeltildi');
            const sariAlarmList = yuklenenExcelVerisi
                .map((m, idx) => ({ ...m, _satirIdx: idx }))
                .filter(m => m.gumruk_durumu === 'belirsiz_yas');
            const kirmiziAlarmList = yuklenenExcelVerisi
                .map((m, idx) => ({ ...m, _satirIdx: idx }))
                .filter(m => m.gumruk_durumu === 'tanimsiz');

            const toplamEngelSayisi = sariAlarmList.length + kirmiziAlarmList.length;

            return (
                <div className="fixed inset-0 bg-black/85 z-[100] flex items-center justify-center p-3 md:p-4 backdrop-blur-sm tff-no-print">
                    <div className="bg-slate-900 border-2 border-emerald-500 rounded-2xl w-full max-w-6xl max-h-[94vh] overflow-hidden flex flex-col shadow-2xl">
                        <div className="bg-emerald-900/50 p-4 border-b border-emerald-500/50 flex justify-between items-center shrink-0">
                            <h2 className="text-base md:text-xl font-black text-emerald-400 tracking-widest uppercase flex items-center gap-2">
                                <span className="text-2xl">📥</span> YENİ BÜLTEN YÜKLEME VE LİG GÜMRÜK MERKEZİ ({aktifIlAdi})
                            </h2>
                            <button onClick={() => { setExcelModalAcik(false); setYuklenenExcelVerisi([]); setExcelHata(null); }} className="text-slate-400 hover:text-white font-bold text-2xl leading-none">✕</button>
                        </div>
                        
                        <div className="p-4 md:p-6 overflow-y-auto flex-1 custom-scrollbar space-y-5">
                            <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl">
                                <h3 className="text-emerald-400 font-bold mb-1.5 flex items-center gap-2">
                                    <span className="text-xl">🛡️</span> 3 Katmanlı Akıllı Lig Gümrüğü &amp; Çift Komiser Zekası Aktif!
                                </h3>
                                <p className="text-xs text-slate-300 leading-relaxed">
                                    Harf hataları ve <b>BAL ➔ P.G.L</b> dönüşümleri otomatik ütülenir; <b>PLAY-OFF</b> ibareleri korunur. Düz <b>U13–U19</b> (veya <b>O14</b>) gibi belirsiz yaş gruplarında sistem sormadan kayıt yapmaz; <b>{aktifIlAdi} Yerel</b> mi yoksa <b>TFF Gelişim</b> mi olduğunu size onaylatır.
                                </p>
                            </div>

                            {yuklenenExcelVerisi.length === 0 && (
                                <div className="flex items-center justify-center w-full">
                                    <label onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} className={`flex flex-col items-center justify-center w-full h-44 border-2 border-dashed rounded-xl cursor-pointer transition-all ${isDragging ? 'border-emerald-500 bg-emerald-900/30 scale-[1.02]' : 'border-slate-600 bg-slate-800 hover:bg-slate-700'}`}>
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6 pointer-events-none">
                                            <span className="text-4xl mb-3">{isDragging ? '📥' : '📊'}</span>
                                            <p className="mb-1 text-sm text-slate-300">{isDragging ? <span className="font-bold text-emerald-400">Dosyayı Bırakın!</span> : <><span className="font-bold text-emerald-400">Excel Seçmek İçin Tıklayın</span> veya Sürükleyin</>}</p>
                                            <p className="text-[11px] text-slate-500 font-mono">.xlsx, .xls, .csv desteklenir</p>
                                        </div>
                                        <input type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={(e) => { if(e.target.files && e.target.files.length > 0) processExcelFile(e.target.files[0]) }} />
                                    </label>
                                </div>
                            )}

                            {excelHata && <div className="bg-red-900/50 border border-red-500 text-red-400 p-4 rounded-lg font-bold text-center">{excelHata}</div>}

                            {yuklenenExcelVerisi.length > 0 && (
                                <div className="space-y-5 animate-fade-in-up">
                                    {/* GÜMRÜK ÖZET SAYAÇLARI */}
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                        <div className="bg-slate-800 border-l-4 border-emerald-500 p-3 rounded-lg">
                                            <div className="text-[10px] font-bold text-slate-400 uppercase">Hazır / Onaylı</div>
                                            <div className="text-2xl font-black text-emerald-400">{tamUyumluList.length}</div>
                                        </div>
                                        <div className="bg-slate-800 border-l-4 border-cyan-500 p-3 rounded-lg">
                                            <div className="text-[10px] font-bold text-slate-400 uppercase">Otomatik Ütülenen</div>
                                            <div className="text-2xl font-black text-cyan-400">{otoDuzeltilenList.length}</div>
                                        </div>
                                        <div className={`bg-slate-800 border-l-4 border-amber-500 p-3 rounded-lg ${sariAlarmList.length > 0 ? 'ring-2 ring-amber-500/50' : ''}`}>
                                            <div className="text-[10px] font-bold text-amber-400 uppercase">Sarı Alarm (Hangi Lig?)</div>
                                            <div className="text-2xl font-black text-amber-400">{sariAlarmList.length}</div>
                                        </div>
                                        <div className={`bg-slate-800 border-l-4 border-red-500 p-3 rounded-lg ${kirmiziAlarmList.length > 0 ? 'ring-2 ring-red-500/50' : ''}`}>
                                            <div className="text-[10px] font-bold text-red-400 uppercase">Kırmızı Alarm (Tanımsız)</div>
                                            <div className="text-2xl font-black text-red-500">{kirmiziAlarmList.length}</div>
                                        </div>
                                    </div>

                                    {/* ⚠️ SARI ALARM KUTUSU: DÜZ U13-U19 BELİRSİZ YAŞ GRUPLARI */}
                                    {sariAlarmList.length > 0 && (
                                        <div className="bg-amber-950/40 border-2 border-amber-500 rounded-xl p-4 space-y-4 shadow-xl">
                                            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-amber-700/50 pb-3">
                                                <div>
                                                    <h4 className="text-amber-400 font-black text-sm md:text-base uppercase tracking-wider flex items-center gap-2">
                                                        <span className="text-xl animate-bounce">⚠️</span> DİKKAT: BELİRSİZ YAŞ GRUBU YAKALANDI ({sariAlarmList.length} MAÇ)
                                                    </h4>
                                                    <p className="text-amber-100/80 text-xs mt-1">
                                                        Aşağıdaki müsabakalarda başında <b>{aktifIlAdi}</b> veya <b>TFF Gelişim</b> yazmıyor. Hakem triyosu, rapor şablonu ve bordronun şaşmaması için lütfen seçiminizi yapın:
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap gap-2 w-full lg:w-auto shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => tumBelirsizleriTopluCoz('yerel')}
                                                        className="flex-1 lg:flex-none bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] px-3.5 py-2.5 rounded-lg uppercase tracking-wider shadow-md transition-transform active:scale-95"
                                                    >
                                                        ⚡ TÜMÜNÜ {aktifIlAdi} YEREL YAP ({sariAlarmList.length})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => tumBelirsizleriTopluCoz('gelisim')}
                                                        className="flex-1 lg:flex-none bg-blue-600 hover:bg-blue-500 text-white font-black text-[11px] px-3.5 py-2.5 rounded-lg uppercase tracking-wider shadow-md transition-transform active:scale-95"
                                                    >
                                                        ⚡ TÜMÜNÜ TFF GELİŞİM YAP ({sariAlarmList.length})
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="space-y-2.5 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                                                {sariAlarmList.map((m) => (
                                                    <div key={`sari-${m._satirIdx}`} className="bg-slate-900/95 border border-amber-600/50 rounded-lg p-3 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                                                        <div className="text-xs space-y-1">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="bg-amber-600 text-slate-950 font-black px-2 py-0.5 rounded text-[10px]">KOD: {m.mac_kodu || '-'}</span>
                                                                <span className="text-emerald-400 font-black uppercase">👨‍✈️ {m.komiser_gorunen_ad}</span>
                                                                <span className="text-slate-400 font-mono text-[11px]">{guvenliTarih(m.tarih)} {m.saat}</span>
                                                            </div>
                                                            <div className="text-white font-bold uppercase">
                                                                {m.ev_sahibi} <span className="text-slate-500">vs</span> {m.misafir_takim}
                                                            </div>
                                                            <div className="text-amber-300 text-[11px]">
                                                                Excel&apos;de <b>&quot;{m.ham_kategori_adi}&quot;</b> yazılmış — Hangi {m.ham_kategori_adi}?
                                                            </div>
                                                        </div>
                                                        <div className="flex flex-wrap gap-2 w-full lg:w-auto shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => excelSatirNeviSec(m._satirIdx, m.secenek_yerel)}
                                                                className="flex-1 lg:flex-none bg-emerald-700 hover:bg-emerald-600 text-white font-black text-[11px] px-3 py-2 rounded-lg border border-emerald-500 transition-colors"
                                                            >
                                                                📍 {m.secenek_yerel}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => excelSatirNeviSec(m._satirIdx, m.secenek_gelisim)}
                                                                className="flex-1 lg:flex-none bg-indigo-700 hover:bg-indigo-600 text-white font-black text-[11px] px-3 py-2 rounded-lg border border-indigo-400 transition-colors"
                                                            >
                                                                🇹🇷 {m.secenek_gelisim}
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* 🚨 KIRMIZI ALARM KUTUSU: TANIMSIZ VEYA BOŞ LİG METİNLERİ */}
                                    {kirmiziAlarmList.length > 0 && (
                                        <div className="bg-red-950/40 border-2 border-red-500 rounded-xl p-4 space-y-3 shadow-xl">
                                            <div>
                                                <h4 className="text-red-400 font-black text-sm md:text-base uppercase tracking-wider flex items-center gap-2">
                                                    <span className="text-xl animate-pulse">🚨</span> KIRMIZI ALARM: TANIMSIZ LİG NEVİSİ ({kirmiziAlarmList.length} MAÇ)
                                                </h4>
                                                <p className="text-red-200/80 text-xs mt-1">
                                                    Bu satırlardaki lig adı hiçbir resmi şablona uymuyor veya boş bırakılmış. Kayıt kilidini açmak için listeden resmi şablonu seçin:
                                                </p>
                                            </div>

                                            <div className="space-y-2.5 max-h-[240px] overflow-y-auto custom-scrollbar pr-1">
                                                {kirmiziAlarmList.map((m) => (
                                                    <div key={`kirmizi-${m._satirIdx}`} className="bg-slate-900 border border-red-700/60 rounded-lg p-3 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
                                                        <div className="text-xs space-y-1">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="bg-red-600 text-white font-black px-2 py-0.5 rounded text-[10px]">KOD: {m.mac_kodu || '-'}</span>
                                                                <span className="text-emerald-400 font-black uppercase">👨‍✈️ {m.komiser_gorunen_ad}</span>
                                                                <span className="text-red-400 font-bold">Excel&apos;de Yazan: &quot;{m.ham_kategori_adi}&quot;</span>
                                                            </div>
                                                            <div className="text-white font-bold uppercase">{m.ev_sahibi} <span className="text-slate-500">vs</span> {m.misafir_takim}</div>
                                                        </div>
                                                        <select
                                                            value=""
                                                            onChange={(e) => {
                                                                if (!e.target.value) return;
                                                                const nihaiDeger = m.gumruk_playoff ? `${e.target.value} PLAY-OFF` : e.target.value;
                                                                excelSatirNeviSec(m._satirIdx, nihaiDeger);
                                                            }}
                                                            className="w-full lg:w-72 bg-slate-950 border-2 border-red-500 text-white font-bold text-xs px-3 py-2.5 rounded-lg cursor-pointer focus:outline-none"
                                                        >
                                                            <option value="">-- Resmi Lig Şablonunu Seçin --</option>
                                                            {resmiSablonlar.map((sablon, sIdx) => (
                                                                <option key={`kirmizi-opt-${sIdx}`} value={sablon}>
                                                                    {m.gumruk_playoff ? `${sablon} PLAY-OFF` : sablon}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* TÜM MAÇLAR ÖNİZLEME VE MANUEL MÜDAHALE TABLOSU */}
                                    <div>
                                        <div className="flex justify-between items-center mb-2">
                                            <h3 className="text-white font-bold text-sm">🔍 Bülten Gümrük Önizlemesi ({yuklenenExcelVerisi.length} Maç)</h3>
                                            <button onClick={() => setYuklenenExcelVerisi([])} className="text-xs font-bold text-amber-400 hover:text-amber-300 underline">Farklı Excel Dosyası Seç</button>
                                        </div>
                                        <div className="bg-slate-800 border border-slate-700 rounded-lg overflow-x-auto max-h-[340px] custom-scrollbar">
                                            <table className="w-full text-left text-xs text-slate-300 whitespace-nowrap">
                                                <thead className="bg-slate-950 text-slate-400 uppercase sticky top-0 z-10">
                                                    <tr>
                                                        <th className="px-3 py-3">Kod</th>
                                                        <th className="px-3 py-3">Tarih / Saat</th>
                                                        <th className="px-3 py-3">Lig Nevisi (Gümrük Kararı)</th>
                                                        <th className="px-3 py-3">Takımlar</th>
                                                        <th className="px-3 py-3">Komiser Eşleşmesi</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {yuklenenExcelVerisi.map((mac, i) => {
                                                        const islesmeBasarili = /^\d+$/.test(mac.komiser_id);
                                                        const alarmVar = mac.gumruk_durumu === 'belirsiz_yas' || mac.gumruk_durumu === 'tanimsiz';
                                                        return (
                                                            <tr key={i} className={`border-b border-slate-700/80 ${alarmVar ? 'bg-amber-950/20' : 'hover:bg-slate-700/40'}`}>
                                                                <td className="px-3 py-2 font-mono text-emerald-400 font-bold">{mac.mac_kodu || '-'}</td>
                                                                <td className="px-3 py-2 font-mono text-[11px]">{guvenliTarih(mac.tarih)} - {mac.saat}</td>
                                                                <td className="px-3 py-2">
                                                                    <div className="flex items-center gap-2">
                                                                        <select
                                                                            value={mac.kategori_adi || ''}
                                                                            onChange={(e) => excelSatirNeviSec(i, e.target.value)}
                                                                            className={`bg-slate-900 border rounded px-2 py-1 text-[11px] font-black uppercase cursor-pointer focus:outline-none ${
                                                                                mac.gumruk_durumu === 'belirsiz_yas'
                                                                                    ? 'border-amber-500 text-amber-400'
                                                                                    : mac.gumruk_durumu === 'tanimsiz'
                                                                                    ? 'border-red-500 text-red-400'
                                                                                    : mac.gumruk_durumu === 'otomatik_duzeltildi'
                                                                                    ? 'border-cyan-500/70 text-cyan-300'
                                                                                    : 'border-slate-600 text-emerald-300'
                                                                            }`}
                                                                        >
                                                                            {!mac.kategori_adi && <option value="">⚠️ SEÇİM BEKLİYOR ({mac.ham_kategori_adi})</option>}
                                                                            {mac.kategori_adi && !resmiSablonlar.includes(mac.kategori_adi) && (
                                                                                <option value={mac.kategori_adi}>{mac.kategori_adi}</option>
                                                                            )}
                                                                            {resmiSablonlar.map((s, idx) => (
                                                                                <option key={`tbl-opt-${idx}`} value={mac.gumruk_playoff && !s.includes('PLAY-OFF') ? `${s} PLAY-OFF` : s}>
                                                                                    {mac.gumruk_playoff && !s.includes('PLAY-OFF') ? `${s} PLAY-OFF` : s}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                        {mac.gumruk_durumu === 'otomatik_duzeltildi' && (
                                                                            <span className="text-[10px] bg-cyan-950 text-cyan-300 border border-cyan-700 px-1.5 py-0.5 rounded font-bold" title={`Excel'de "${mac.ham_kategori_adi}" yazıyordu`}>
                                                                                🛠️ {mac.ham_kategori_adi}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                                <td className="px-3 py-2 font-bold text-white">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</td>
                                                                <td className="px-3 py-2">
                                                                    <span className={`px-2 py-1 rounded text-[11px] font-bold ${islesmeBasarili ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-700' : 'bg-amber-900/50 text-amber-400 border border-amber-700'}`}>
                                                                        {islesmeBasarili ? `✓ ${mac.komiser_gorunen_ad} (${mac.komiser_id})` : `⚠️ ATANMADI (${mac.raw_komiser_name || 'Boş'})`}
                                                                    </span>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {yuklenenExcelVerisi.length > 0 && (
                            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0">
                                <div className="text-xs font-bold">
                                    {toplamEngelSayisi > 0 ? (
                                        <span className="text-amber-400 flex items-center gap-1.5">
                                            🔒 Kayıt kilidini açmak için kalan <b>{toplamEngelSayisi}</b> lig uyarısını onaylayın.
                                        </span>
                                    ) : (
                                        <span className="text-emerald-400 flex items-center gap-1.5">
                                            ✅ Tüm müsabakalar ({yuklenenExcelVerisi.length} adet) resmi şablon kontrolünden geçti!
                                        </span>
                                    )}
                                </div>
                                <div className="flex gap-3 w-full sm:w-auto justify-end">
                                    <button onClick={() => setYuklenenExcelVerisi([])} className="px-5 py-3 rounded-lg font-bold text-slate-400 hover:text-white transition-colors text-xs uppercase">İptal Et</button>
                                    <button
                                        onClick={bulteniVeritabaninaKaydet}
                                        disabled={excelKaydediliyor || toplamEngelSayisi > 0}
                                        className={`font-black px-6 py-3 rounded-lg shadow-lg uppercase tracking-widest text-xs flex items-center gap-2 transition-all ${
                                            toplamEngelSayisi > 0
                                                ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                        }`}
                                    >
                                        {excelKaydediliyor
                                            ? '⚙️ İŞLENİYOR...'
                                            : toplamEngelSayisi > 0
                                            ? `🔒 ÖNCE ${toplamEngelSayisi} UYARIYI ÇÖZÜN`
                                            : '🚀 BÜLTENİ SİSTEME KAYDET'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            );
        })()}

        {/* 🔥 ANA İÇERİK EKRANI (ZAMAN MAKİNESİ VE LİSTELER) 🔥 */}
        {yukleniyor ? (
          <div className="flex flex-col items-center justify-center py-20"><div className="w-12 h-12 border-4 border-slate-700 border-t-red-600 rounded-full animate-spin mb-4"></div><p className="text-slate-400 font-bold animate-pulse tracking-widest">VERİLER ÇEKİLİYOR...</p></div>
        ) : (
          <div className="space-y-8 animate-fade-in-up">
            
            <div className="mb-6 bg-slate-800 p-4 rounded-xl border border-slate-700 shadow-xl relative z-10">
                <div className="flex items-center gap-3">
                    <span className="text-2xl hidden md:block">🔍</span>
                    <input 
                        type="text" 
                        value={genelArama} 
                        onChange={(e) => setGenelArama(e.target.value)} 
                        placeholder="Maç Kodu, Takım, Saha, Komiser veya Lig Adı ile Tüm Sezonda Ara..." 
                        className="w-full bg-slate-900 border-2 border-slate-600 text-white font-bold px-4 py-3 rounded-lg focus:border-blue-500 focus:outline-none transition-colors"
                    />
                    {genelArama && (
                        <button onClick={() => setGenelArama('')} className="bg-red-900/50 hover:bg-red-800 text-red-400 px-4 py-3 rounded-lg font-bold transition-colors">TEMİZLE</button>
                    )}
                </div>
                
                {genelArama.length >= 2 && (
                    <div className="mt-4 bg-slate-900 rounded-lg border border-slate-700 max-h-[400px] overflow-y-auto custom-scrollbar p-2">
                        {aramaSonuclari.length === 0 ? (
                            <div className="p-4 text-center text-slate-500 font-bold">Bu aramaya uygun maç bulunamadı.</div>
                        ) : (
                            <div className="space-y-2">
                                <div className="p-2 text-xs font-bold text-slate-400 uppercase border-b border-slate-700 mb-2">
                                    Toplam {aramaSonuclari.length} sonuç bulundu
                                </div>
                                {aramaSonuclari.map((mac, i) => (
                                    <div 
                                        key={`arama-${i}`} 
                                        // 🔥 TAM EKRAN RAPOR ROKETİ (DETAYLI RAPOR GÖNDERİLMEMİŞSE BOŞ KAĞIT YERİNE UYARI VERİR) 🔥
                                        onClick={() => {
                                            if (detayliRaporGosterilirMi(mac.kategori_adi) && !parseDetay(mac.tff_rapor_detaylari)?.detayli_kaydedildi) {
                                                alert(`🚨 DETAYLI RAPOR HENÜZ GÖNDERİLMEDİ!\n\n${komiserIsmiBul(mac.komiser_id)} bu müsabakanın henüz sadece Hızlı Skorunu girmiştir; hakemlerin yer aldığı TFF Detaylı Raporunu henüz göndermemiştir.`);
                                                return;
                                            }
                                            setTamEkranRaporMac(mac);
                                        }}
                                        className="bg-slate-800 border border-slate-600 rounded-lg p-3 flex flex-col md:flex-row justify-between items-start md:items-center hover:bg-slate-700 transition-colors gap-3 cursor-pointer hover:border-blue-500 hover:shadow-[0_0_15px_rgba(59,130,246,0.3)]"
                                    >
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                                <span className="bg-blue-900 text-blue-300 text-[10px] font-black px-2 py-0.5 rounded shadow">KOD: {mac.mac_kodu}</span>
                                                <span className="text-slate-400 text-[10px] font-bold uppercase">{mac.kategori_adi}</span>
                                                <span className="text-slate-500 text-[10px] ml-1">{guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</span>
                                            </div>
                                            <div className="text-white text-sm font-bold uppercase">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</div>
                                            <div className="text-[10px] text-emerald-400 font-mono mt-1">Saha: {mac.saha} | Komiser: <span className="text-emerald-300 font-bold">{komiserIsmiBul(mac.komiser_id)}</span></div>
                                        </div>
                                        <div className="text-right flex flex-row md:flex-col items-center md:items-end gap-2 w-full md:w-auto">
                                            <span className={`px-2 py-1 rounded text-[10px] font-black ${mac.skor_girildi ? 'bg-green-900 text-green-300' : 'bg-slate-700 text-slate-400'}`}>
                                                {mac.skor_girildi && mac.ev_sahibi_skor !== null ? `${mac.ev_sahibi_skor} - ${mac.misafir_skor}` : 'Skor Yok'}
                                            </span>
                                            {mac.olay_durumu === 'emniyetlik_olay' && <span className="bg-red-600 text-white text-[9px] px-2 py-0.5 rounded font-black">EMNİYET</span>}
                                            {mac.olay_durumu === 'teknik_olay' && <span className="bg-amber-600 text-white text-[9px] px-2 py-0.5 rounded font-black">İHRAÇ</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {Object.keys(haftalikGruplar).length > 0 && (
                <div className="bg-slate-900 p-2 rounded-lg flex overflow-x-auto gap-2 mb-6 shadow-inner custom-scrollbar items-center border border-slate-700">
                    <span className="text-slate-500 font-bold text-xs uppercase tracking-widest px-3">ZAMAN MAKİNESİ:</span>
                    {Object.keys(haftalikGruplar).map(Number).sort((a,b) => a-b).map(haftaNo => (
                        <button key={haftaNo} onClick={() => setGoruntulenenHafta(haftaNo)} className={`px-4 py-2.5 rounded font-bold text-xs whitespace-nowrap transition-colors border shadow-sm ${goruntulenenHafta === haftaNo ? 'bg-blue-600 text-white border-blue-500' : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-white'}`}>{haftaNo === globalAktifHaftaNo ? `🔥 AKTİF OPERASYON (${haftaNo}. HAFTA)` : `📁 ${haftaNo}. HAFTA ARŞİVİ`}</button>
                    ))}
                </div>
            )}

            {/* 🔥 ŞİFRE SIFIRLAMA TALEPLERİ RADARI 🔥 */}
            {sifreTalepleri.length > 0 && (
                <div className="bg-red-950/40 border-2 border-red-500 rounded-2xl p-6 mb-6 shadow-2xl animate-fade-in-down">
                    <div className="flex items-center gap-3 mb-4 border-b border-red-900/50 pb-3">
                        <span className="text-3xl animate-pulse">🚨</span>
                        <div>
                            <h3 className="text-red-400 font-black text-xl tracking-widest uppercase">ŞİFRE SIFIRLAMA TALEPLERİ</h3>
                            <p className="text-slate-300 text-xs mt-1">Dışarıda kapıda kalan {sifreTalepleri.length} komiser sizden şifre belirlemenizi bekliyor.</p>
                        </div>
                    </div>
                    
                    <div className="space-y-3">
                        {sifreTalepleri.map((talep) => (
                            <div key={talep.id} className="bg-slate-900 border border-red-900/50 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded shadow">SİCİL: {talep.komiser_id}</span>
                                        <span className="text-slate-400 text-[10px]">{new Date(talep.created_at).toLocaleString('tr-TR')}</span>
                                    </div>
                                    <div className="text-white text-base font-bold uppercase">{talep.ad_soyad || komiserIsmiBul(talep.komiser_id)}</div>
                                </div>
                                
                                <div className="flex items-center gap-2 w-full md:w-auto">
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500 text-xs font-bold">YENİ ŞİFRE:</span>
                                        <input 
                                            type="text" 
                                            maxLength={4}
                                            placeholder="1923"
                                            value={yeniSifreler[talep.id] !== undefined ? yeniSifreler[talep.id] : '1923'}
                                            onChange={(e) => setYeniSifreler({...yeniSifreler, [talep.id]: e.target.value})}
                                            className="bg-slate-950 text-white border border-slate-600 rounded-lg pl-20 pr-3 py-2.5 text-sm focus:outline-none focus:border-red-500 font-black tracking-widest w-40 text-center"
                                        />
                                    </div>
                                    <button 
                                        onClick={() => sifreTalebiniOnayla(talep.id, talep.komiser_id)}
                                        disabled={talepIslemiYapiliyor === talep.id}
                                        className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white text-xs font-black px-4 py-3 rounded-lg shadow-lg transition-colors whitespace-nowrap"
                                    >
                                        {talepIslemiYapiliyor === talep.id ? '⚙️ İŞLENİYOR...' : 'ONAYLA'}
                                    </button>
                                    <button 
                                        onClick={() => sifreTalebiniReddet(talep.id)}
                                        disabled={talepIslemiYapiliyor === talep.id}
                                        className="bg-slate-800 hover:bg-red-900 text-slate-400 hover:text-red-400 border border-slate-700 px-3 py-3 rounded-lg text-xs font-bold transition-colors"
                                    >
                                        ✕
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {!isArsiv && atanmayanMaclar.length > 0 && (
                <div className="bg-red-950/60 border-2 border-red-600 rounded-2xl p-6 mb-6 shadow-2xl animate-pulse">
                    <h3 className="text-red-400 font-black text-xl mb-4 flex items-center gap-3"><span className="text-3xl">🚨</span> DİKKAT: ATANMAMIŞ {atanmayanMaclar.length} ADET MAÇ VAR!</h3>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-2">
                        {atanmayanMaclar.map((mac, idx) => (
                            <div key={mac.id || `bos-${idx}`} className="bg-slate-900 border border-red-900/80 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1"><span className="bg-red-600 text-white text-[10px] font-black px-2 py-0.5 rounded shadow">KOD: {mac.mac_kodu}</span><span className="text-blue-400 text-xs font-bold uppercase">{mac.kategori_adi}</span></div>
                                    <span className="text-white text-base font-bold">{mac.ev_sahibi} <span className="text-slate-500 font-normal">vs</span> {mac.misafir_takim}</span>
                                    <div className="text-[11px] text-slate-400 font-mono mt-1">{mac.saha} | {guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)}</div>
                                </div>
                                <div className="flex gap-2 w-full md:w-auto">
                                    <select value={atamaSelects[mac.id] || ''} onChange={(e) => setAtamaSelects({...atamaSelects, [mac.id]: e.target.value})} className="flex-1 bg-slate-950 text-white border border-slate-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500 cursor-pointer font-bold"><option value="">-- Komiser Seç --</option>{tumKomiserler.sort((a,b) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map(k => (<option key={k.komiser_id} value={k.komiser_id}>{k.ad_soyad}</option>))}</select>
                                    <button onClick={() => islemYapAta(mac.id)} className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black px-4 py-2 rounded-lg shadow-lg">ATA</button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            
            {/* 🔥 YENİ 6'LI OPERASYON RADAR PANELİ 🔥 */}
            {(() => {
                const onayBekleyenKomiserSayisi = new Set(gosterilenMaclar.filter((m:any) => !m.tebellug_edildi && !m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null').map((m:any) => m.komiser_id)).size;
                const akibetiBeklenenMacSayisi = gosterilenMaclar.filter((m:any) => !m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null').length;
                const raporBekleyenMacSayisi = gosterilenMaclar.filter((m:any) => m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null' && detayliRaporGosterilirMi(m.kategori_adi) && !parseDetay(m.tff_rapor_detaylari)?.detayli_kaydedildi).length;
                const toplamMacSayisi = gosterilenMaclar.filter((m:any) => m.mac_durumu !== 'iptal_edildi').length;
                
                return (
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 lg:gap-4 mb-6">
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-blue-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">TOPLAM</h3>
                            <div className="text-2xl md:text-3xl font-black text-white">{toplamMacSayisi}</div>
                            <div className="text-[9px] text-blue-400 font-bold mt-1 tracking-widest uppercase">MÜSABAKA</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-red-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">EMNİYETLİK</h3>
                            <div className="text-2xl md:text-3xl font-black text-red-500">{emniyetlikMaclar.length}</div>
                            <div className="text-[9px] text-red-400 font-bold mt-1 tracking-widest uppercase">MÜSABAKA</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-amber-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">TEKNİK DİS.</h3>
                            <div className="text-2xl md:text-3xl font-black text-amber-500">{teknikMaclar.length}</div>
                            <div className="text-[9px] text-amber-400 font-bold mt-1 tracking-widest uppercase">MÜSABAKA</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-purple-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">UYARI BEKLEYEN</h3>
                            <div className="text-2xl md:text-3xl font-black text-purple-400">{onayBekleyenKomiserSayisi}</div>
                            <div className="text-[9px] text-purple-400 font-bold mt-1 tracking-widest uppercase">SAHA KOMİSERİ</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-emerald-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">AKIBETİ BEK.</h3>
                            <div className="text-2xl md:text-3xl font-black text-emerald-400">{akibetiBeklenenMacSayisi}</div>
                            <div className="text-[9px] text-emerald-500 font-bold mt-1 tracking-widest uppercase">MÜSABAKA</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-pink-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">RAPOR BEK.</h3>
                            <div className="text-2xl md:text-3xl font-black text-pink-500">{raporBekleyenMacSayisi}</div>
                            <div className="text-[9px] text-pink-400 font-bold mt-1 tracking-widest uppercase">MÜSABAKA</div>
                        </div>
                        <div className="bg-slate-800 rounded-xl p-4 border-b-4 border-slate-500 shadow-lg flex flex-col justify-between hover:bg-slate-700 transition-colors">
                            <h3 className="text-slate-400 font-bold text-[10px] uppercase tracking-widest mb-1 truncate">ATANMAYAN</h3>
                            <div className="text-2xl md:text-3xl font-black text-slate-400">{atanmayanMaclar.length}</div>
                            <div className="text-[9px] text-slate-500 font-bold mt-1 tracking-widest uppercase">BOŞ GÖREV</div>
                        </div>
                    </div>
                )
            })()}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                    {dinamikKategoriler.map(kat => (
                        <div key={kat.id} className="mb-6">
                            <button onClick={() => kat.setAcik(!kat.acik)} className={`w-full flex justify-between items-center p-4 rounded-xl shadow-lg mb-3 hover:brightness-110 transition-all ${kat.id === 'emniyet' && sirenAktif ? 'police-siren-active text-white' : kat.bgClass}`}>
                                <div className="flex items-center gap-3"><span className="text-2xl">{kat.icon}</span><h2 className={`text-lg font-black tracking-widest uppercase ${(kat.id === 'emniyet' && sirenAktif) ? 'text-white drop-shadow-md' : kat.hoverText}`}>{kat.baslik}</h2></div>
                                <div className="flex items-center gap-4"><span className={`${(kat.id === 'emniyet' && sirenAktif) ? 'bg-white text-red-600' : kat.btnClass} px-3 py-1 rounded-full text-xs font-bold shadow-lg`}>{kat.maclar.length} MAÇ</span><span className={`text-2xl transition-transform ${kat.acik ? 'rotate-180' : ''}`}>▼</span></div>
                            </button>
                            {kat.acik && (
                                <div className="space-y-4 max-h-[800px] overflow-y-auto custom-scrollbar pr-2 mb-4">
                                    {kat.maclar.length === 0 ? (
                                        <div className="bg-slate-800 border border-slate-700 p-6 rounded-xl text-center text-slate-500 font-bold uppercase tracking-widest text-xs">Bu kategoride maç bulunmuyor</div>
                                    ) : (
                                        kat.maclar.map((mac) => <RaporDurumKarti key={mac.id} mac={mac} tip={kat.tip as any} isArsiv={isArsiv} />)
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                    
                    <div className="mb-6">
                        <button onClick={() => setKategoriIptalAcik(!kategoriIptalAcik)} className="w-full flex justify-between items-center bg-slate-900 border border-red-900/50 p-4 rounded-xl shadow-lg mb-3 hover:bg-slate-800 transition-all">
                            <div className="flex items-center gap-3"><span className="text-2xl opacity-50">⛔</span><h2 className="text-lg font-black tracking-widest uppercase text-slate-500 line-through">İPTAL EDİLEN MAÇLAR</h2></div>
                            <div className="flex items-center gap-4"><span className="bg-slate-800 text-slate-500 px-3 py-1 rounded-full text-xs font-bold shadow-inner">{iptalEdilenMaclar.length} MAÇ</span><span className={`text-xl text-slate-600 transition-transform ${kategoriIptalAcik ? 'rotate-180' : ''}`}>▼</span></div>
                        </button>
                        {kategoriIptalAcik && (
                            <div className="space-y-4 max-h-[600px] overflow-y-auto custom-scrollbar pr-2 opacity-75">
                                {iptalEdilenMaclar.length === 0 ? (
                                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl text-center text-slate-600 font-bold uppercase tracking-widest text-xs">Bu kategoride maç bulunmuyor</div>
                                ) : (
                                    iptalEdilenMaclar.map((mac) => <RaporDurumKarti key={mac.id} mac={mac} tip="iptal" isArsiv={isArsiv} />)
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div>
                    {/* 🔥 YENİ EKLENEN SAĞ SÜTUN PANELLERİ BAŞLANGICI 🔥 */}
        {(() => {
            const tBekleyen = gosterilenMaclar.filter((m:any) => !m.tebellug_edildi && !m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null');
            const sBekleyen = gosterilenMaclar.filter((m:any) => m.tebellug_edildi && !m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null');
            const rBekleyen = gosterilenMaclar.filter((m:any) => m.skor_girildi && m.mac_durumu !== 'iptal_edildi' && m.komiser_id && m.komiser_id !== 'null' && detayliRaporGosterilirMi(m.kategori_adi) && !parseDetay(m.tff_rapor_detaylari)?.detayli_kaydedildi);

            // 1. ONAY BEKLEYENLERİ KOMİSERE GÖRE GRUPLA
            const onayBekleyenKomiserlerMap = new Map();
            tBekleyen.forEach((mac: any) => {
                if (!onayBekleyenKomiserlerMap.has(mac.komiser_id)) {
                    onayBekleyenKomiserlerMap.set(mac.komiser_id, {
                        komiser_id: mac.komiser_id,
                        isim: komiserIsmiBul(mac.komiser_id),
                        maclar: []
                    });
                }
                onayBekleyenKomiserlerMap.get(mac.komiser_id).maclar.push(mac);
            });
            const onayBekleyenKomiserler = Array.from(onayBekleyenKomiserlerMap.values()).sort((a:any,b:any) => a.isim.localeCompare(b.isim, 'tr-TR'));

            // 2. SKOR BEKLEYENLERİ KOMİSERE GÖRE GRUPLA
            const skorBekleyenKomiserlerMap = new Map();
            sBekleyen.forEach((mac: any) => {
                if (!skorBekleyenKomiserlerMap.has(mac.komiser_id)) {
                    skorBekleyenKomiserlerMap.set(mac.komiser_id, {
                        komiser_id: mac.komiser_id,
                        isim: komiserIsmiBul(mac.komiser_id),
                        maclar: []
                    });
                }
                skorBekleyenKomiserlerMap.get(mac.komiser_id).maclar.push(mac);
            });
            const skorBekleyenKomiserler = Array.from(skorBekleyenKomiserlerMap.values()).sort((a:any,b:any) => a.isim.localeCompare(b.isim, 'tr-TR'));

            // 3. RAPOR BEKLEYENLERİ KOMİSERE GÖRE GRUPLA
            const raporBekleyenKomiserlerMap = new Map();
            rBekleyen.forEach((mac: any) => {
                if (!raporBekleyenKomiserlerMap.has(mac.komiser_id)) {
                    raporBekleyenKomiserlerMap.set(mac.komiser_id, {
                        komiser_id: mac.komiser_id,
                        isim: komiserIsmiBul(mac.komiser_id),
                        maclar: []
                    });
                }
                raporBekleyenKomiserlerMap.get(mac.komiser_id).maclar.push(mac);
            });
            const raporBekleyenKomiserler = Array.from(raporBekleyenKomiserlerMap.values()).sort((a:any,b:any) => a.isim.localeCompare(b.isim, 'tr-TR'));

            return (
                <>
                    {/* 1. GÖREVİ ONAYLAMAYANLAR */}
                    <details open className="bg-slate-900 border-2 border-purple-900 rounded-xl overflow-hidden shadow-xl mb-6 group cursor-pointer">
                        <summary className="w-full flex justify-between items-center p-4 bg-purple-950 hover:bg-purple-900 transition-colors list-none [&::-webkit-details-marker]:hidden">
                            <h3 className="text-purple-300 font-black tracking-widest text-sm flex items-center gap-2">
                                <span className="text-xl">📢</span> GÖREVİ ONAYLAMAYANLAR
                            </h3>
                            <div className="flex items-center gap-3">
                                <span className="bg-purple-600 text-white text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full shadow">{onayBekleyenKomiserler.length} KİŞİ / {tBekleyen.length} MAÇ</span>
                                <span className="text-purple-400 group-open:rotate-180 transition-transform text-lg">▼</span>
                            </div>
                        </summary>
                        <div className="p-4 space-y-4 bg-slate-900/50 cursor-default">
                            {onayBekleyenKomiserler.map((komiserObj: any, idx: number) => (
                                <details key={`ok-${idx}`} className="bg-slate-800 border border-purple-800/50 rounded-lg shadow-md overflow-hidden group/komiser">
                                    <summary className="p-3 bg-purple-900/30 hover:bg-purple-800/40 border-b border-purple-800/30 flex justify-between items-center cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                        <div className="font-black text-white text-xs sm:text-sm uppercase flex items-center gap-2">
                                            <span className="text-purple-400">👤</span> {komiserObj.isim}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-purple-300 text-[10px] font-bold bg-purple-950 px-2 py-1 rounded shadow-inner">{komiserObj.maclar.length} Görev Bekliyor</span>
                                            <span className="text-purple-500 group-open/komiser:rotate-180 transition-transform">▼</span>
                                        </div>
                                    </summary>
                                    <div className="p-3 space-y-3 bg-slate-800/50">
                                        {komiserObj.maclar.map((mac: any) => (
                                            <div key={mac.id} className="bg-slate-900 border border-slate-700 p-3 rounded shadow-sm">
                                                <div className="flex flex-col mb-2">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="bg-purple-900/50 text-purple-300 text-[9px] font-black px-2 py-0.5 rounded tracking-widest border border-purple-700 shadow-sm">KOD: {mac.mac_kodu}</span>
                                                        <span className="text-slate-400 text-[10px] font-bold">📅 {guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)} | 📍 {mac.saha} | {mac.kategori_adi}</span>
                                                    </div>
                                                    <h4 className="text-white font-black text-xs uppercase">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</h4>
                                                </div>
                                                
                                                <div className="flex flex-wrap justify-end gap-2 mt-3 pt-2 border-t border-slate-700/50">
                                                    <button onClick={() => macIptalEt(mac.id)} className="bg-red-950/40 hover:bg-red-800/80 text-red-500 border border-red-900 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">⛔ İPTAL ET</button>
                                                    <button onClick={() => setDegisimAcikMacId(degisimAcikMacId === mac.id ? null : mac.id)} className="bg-blue-900/40 hover:bg-blue-800/80 text-blue-400 border border-blue-800/50 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">🔄 KOMİSER DEĞİŞTİR</button>
                                                    <button onClick={() => acBilgiGuncellePenceresi(mac)} className="bg-amber-900/40 hover:bg-amber-800/80 text-amber-400 border border-amber-800/50 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">✏️ BİLGİ GÜNCELLE</button>
                                                </div>

                                                {degisimAcikMacId === mac.id && (
                                                    <div className="mt-2 p-2 bg-slate-950 rounded border border-blue-900/50 flex flex-col gap-2 animate-fade-in-down">
                                                        <select value={yeniKomiserId} onChange={(e) => setYeniKomiserId(e.target.value)} className="w-full bg-slate-900 text-white border border-slate-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-bold cursor-pointer">
                                                            <option value="">-- Yeni Komiser Seç --</option>
                                                            {tumKomiserler.sort((a:any,b:any) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map((k:any) => <option key={k.komiser_id} value={k.komiser_id}>{k.ad_soyad}</option>)}
                                                        </select>
                                                        <button onClick={() => islemYapDevir(mac.id)} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-1.5 rounded mt-1 shadow-md">ONAYLA</button>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </details>
                            ))}
                            {onayBekleyenKomiserler.length === 0 && <div className="text-center text-slate-500 text-xs font-bold py-4">Bekleyen komiser yok.</div>}
                        </div>
                    </details>

                    {/* 2. SKOR BEKLENEN MAÇLAR */}
                    <details open className="bg-slate-900 border-2 border-slate-700 rounded-xl overflow-hidden shadow-xl mb-6 group cursor-pointer">
                        <summary className="w-full flex justify-between items-center p-4 bg-slate-800 hover:bg-slate-700 transition-colors list-none [&::-webkit-details-marker]:hidden">
                            <h3 className="text-slate-300 font-black tracking-widest text-sm flex items-center gap-2">
                                <span className="text-xl">⏳</span> SKOR BEKLENEN MAÇLAR
                            </h3>
                            <div className="flex items-center gap-3">
                                <span className="bg-slate-600 text-white text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full shadow">{skorBekleyenKomiserler.length} KİŞİ / {sBekleyen.length} MAÇ</span>
                                <span className="text-slate-400 group-open:rotate-180 transition-transform text-lg">▼</span>
                            </div>
                        </summary>
                        <div className="p-4 space-y-4 bg-slate-900/50 cursor-default">
                            {skorBekleyenKomiserler.map((komiserObj: any, idx: number) => (
                                <details key={`sk-${idx}`} className="bg-slate-800 border border-slate-700 rounded-lg shadow-md overflow-hidden group/skor">
                                    <summary className="p-3 bg-slate-700/30 hover:bg-slate-700/50 border-b border-slate-600/30 flex justify-between items-center cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                        <div className="font-black text-white text-xs sm:text-sm uppercase flex items-center gap-2">
                                            <span className="text-slate-400">👤</span> {komiserObj.isim}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-slate-300 text-[10px] font-bold bg-slate-900 px-2 py-1 rounded shadow-inner">{komiserObj.maclar.length} Skor Bekliyor</span>
                                            <span className="text-slate-500 group-open/skor:rotate-180 transition-transform">▼</span>
                                        </div>
                                    </summary>
                                    <div className="p-3 space-y-3 bg-slate-800/50">
                                        {komiserObj.maclar.map((mac: any) => (
                                            <div key={mac.id} className="bg-slate-900 border border-slate-700 p-3 rounded shadow-sm">
                                                <div className="flex flex-col mb-2">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="bg-slate-700 text-slate-300 text-[9px] font-black px-2 py-0.5 rounded tracking-widest border border-slate-600 shadow-sm">KOD: {mac.mac_kodu}</span>
                                                        <span className="text-slate-400 text-[10px] font-bold">📅 {guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)} | 📍 {mac.saha} | {mac.kategori_adi}</span>
                                                    </div>
                                                    <h4 className="text-white font-black text-xs uppercase">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</h4>
                                                </div>
                                                
                                                <div className="flex flex-wrap justify-end gap-2 mt-3 pt-2 border-t border-slate-700/50">
                                                    <button onClick={() => macIptalEt(mac.id)} className="bg-red-950/40 hover:bg-red-800/80 text-red-500 border border-red-900 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">⛔ İPTAL ET</button>
                                                    <button onClick={() => setDegisimAcikMacId(degisimAcikMacId === mac.id ? null : mac.id)} className="bg-blue-900/40 hover:bg-blue-800/80 text-blue-400 border border-blue-800/50 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">🔄 KOMİSER DEĞİŞTİR</button>
                                                    <button onClick={() => acBilgiGuncellePenceresi(mac)} className="bg-amber-900/40 hover:bg-amber-800/80 text-amber-400 border border-amber-800/50 px-3 py-1.5 rounded text-[10px] md:text-xs font-bold transition-colors">✏️ BİLGİ GÜNCELLE</button>
                                                </div>

                                                {degisimAcikMacId === mac.id && (
                                                    <div className="mt-2 p-2 bg-slate-950 rounded border border-blue-900/50 flex flex-col gap-2 animate-fade-in-down">
                                                        <select value={yeniKomiserId} onChange={(e) => setYeniKomiserId(e.target.value)} className="w-full bg-slate-900 text-white border border-slate-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500 font-bold cursor-pointer">
                                                            <option value="">-- Yeni Komiser Seç --</option>
                                                            {tumKomiserler.sort((a:any,b:any) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map((k:any) => <option key={k.komiser_id} value={k.komiser_id}>{k.ad_soyad}</option>)}
                                                        </select>
                                                        <button onClick={() => islemYapDevir(mac.id)} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-1.5 rounded mt-1 shadow-md">ONAYLA</button>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </details>
                            ))}
                            {skorBekleyenKomiserler.length === 0 && <div className="text-center text-slate-500 text-xs font-bold py-4">Skor beklenen maç yok.</div>}
                        </div>
                    </details>

                    {/* 3. DETAYLI RAPOR BEKLENEN MAÇLAR */}
                    <details open className="bg-slate-900 border-2 border-pink-900/50 rounded-xl overflow-hidden shadow-xl mb-6 group cursor-pointer">
                        <summary className="w-full flex justify-between items-center p-4 bg-pink-950/30 hover:bg-pink-900/40 transition-colors list-none [&::-webkit-details-marker]:hidden">
                            <h3 className="text-pink-400 font-black tracking-widest text-sm flex items-center gap-2">
                                <span className="text-xl">📝</span> DETAYLI RAPOR BEKLEYEN MAÇLAR
                            </h3>
                            <div className="flex items-center gap-3">
                                <span className="bg-pink-900/80 text-pink-200 text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full shadow border border-pink-700">{raporBekleyenKomiserler.length} KİŞİ / {rBekleyen.length} MAÇ</span>
                                <span className="text-pink-500 group-open:rotate-180 transition-transform text-lg">▼</span>
                            </div>
                        </summary>
                        <div className="p-4 space-y-4 bg-slate-900/50 cursor-default">
                            {raporBekleyenKomiserler.map((komiserObj: any, idx: number) => (
                                <details key={`rk-${idx}`} className="bg-slate-800 border border-pink-900/50 rounded-lg shadow-md overflow-hidden group/rapor">
                                    <summary className="p-3 bg-pink-950/20 hover:bg-pink-900/30 border-b border-pink-900/30 flex justify-between items-center cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                        <div className="font-black text-white text-xs sm:text-sm uppercase flex items-center gap-2">
                                            <span className="text-pink-500">👤</span> {komiserObj.isim}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-pink-300 text-[10px] font-bold bg-pink-950 px-2 py-1 rounded shadow-inner border border-pink-900/50">{komiserObj.maclar.length} Rapor Bekliyor</span>
                                            <span className="text-pink-600 group-open/rapor:rotate-180 transition-transform">▼</span>
                                        </div>
                                    </summary>
                                    <div className="p-3 space-y-3 bg-slate-800/50">
                                        {komiserObj.maclar.map((mac: any) => (
                                            <div key={mac.id} className="bg-slate-900 border border-slate-700 p-3 rounded shadow-sm">
                                                <div className="flex flex-col mb-2">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="bg-pink-950 text-pink-400 text-[9px] font-black px-2 py-0.5 rounded tracking-widest border border-pink-800 shadow-sm">KOD: {mac.mac_kodu}</span>
                                                        <span className="text-slate-400 text-[10px] font-bold">📅 {guvenliTarih(mac.tarih)} - {guvenliSaat(mac.saat)} | 📍 {mac.saha} | {mac.kategori_adi}</span>
                                                    </div>
                                                    <h4 className="text-white font-black text-xs uppercase">{mac.ev_sahibi} <span className="text-slate-500">vs</span> {mac.misafir_takim}</h4>
                                                    
                                                    <div className="mt-3 bg-pink-950/40 border border-pink-900/50 p-3 rounded-lg shadow-inner flex items-start gap-3">
                                                        <span className="text-xl animate-pulse">🚨</span>
                                                        <p className="text-pink-400 text-xs md:text-sm font-black leading-snug pt-0.5">
                                                            Hızlı skor girilmiş ({mac.ev_sahibi_skor} - {mac.misafir_skor}), ancak detaylı TFF raporu GÖNDERİLMEDİ!
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </details>
                            ))}
                            {raporBekleyenKomiserler.length === 0 && <div className="text-center text-slate-500 text-xs font-bold py-4">Detaylı rapor beklenen maç yok.</div>}
                        </div>
                    </details>
                </>
            );
        })()}
        {/* 🔥 YENİ EKLENEN SAĞ SÜTUN PANELLERİ BİTİŞİ 🔥 */}
                    <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl relative overflow-hidden group mb-6">
                        <button onClick={() => setKategoriMazeretAcik(!kategoriMazeretAcik)} className="w-full flex justify-between items-center group focus:outline-none relative z-10">
                            <div className="flex items-center gap-2 text-left">
                                <span className="text-2xl">📅</span>
                                <div>
                                    <h2 className="text-white font-black text-lg uppercase tracking-widest group-hover:text-blue-400 transition-colors">GELECEK HAFTA MAZERETLERİ</h2>
                                    <p className="text-xs text-slate-400 font-bold">{gelecekHaftaNo}. Hafta ({getHaftaTarihAraligi(gelecekHaftaNo)}) • {gelecekHaftaMazeretleri.length} Komiser Bildirdi</p>
                                </div>
                            </div>
                            <span className={`text-2xl text-slate-500 transition-transform ${kategoriMazeretAcik ? 'rotate-180' : ''}`}>▼</span>
                        </button>
                        
                        {kategoriMazeretAcik && (
                            <div className="mt-4 pt-4 border-t border-slate-700 animate-fade-in-down relative z-10">
                                <div className="flex flex-wrap gap-1.5 mb-3">
                                    {[1, 2, 3, 4, 5, 6].map((offset) => {
                                        const hNo = globalAktifHaftaNo + offset;
                                        const buHaftaSayi = (tumMazeretler || []).filter((x: any) => Number(x.hafta_no) === hNo).length;
                                        return (
                                            <button
                                                key={`adm-mh-${hNo}`}
                                                type="button"
                                                onClick={() => setSeciliAdminMazeretHafta(hNo)}
                                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-colors ${
                                                    gelecekHaftaNo === hNo
                                                        ? 'bg-purple-600 text-white border-purple-400 shadow'
                                                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                                                }`}
                                            >
                                                {hNo}. HAFTA ({buHaftaSayi})
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="flex flex-wrap justify-end gap-3 mb-4 border-b border-slate-700 pb-4">
                                    <button 
                                        onClick={async () => {
                                            if(!window.confirm(`DİKKAT: Sadece bugün (25 Ekim) saat 21:00'dan ÖNCE sızmış eski kayıtlar silinecek. 21:00'dan sonra giren gerçek kayıtlar GÜVENDE KALACAK. Onaylıyor musunuz?`)) return;
                                            try {
                                                const { error } = await supabase.from('mazeretler')
                                                    .delete()
                                                    .eq('hafta_no', gelecekHaftaNo)
                                                    .eq('sehir', aktifAdmin?.sehir || 'izmir')
                                                    .lt('created_at', '2026-10-25T18:00:00Z');
                                                
                                                if (error) throw error;
                                                alert(`✅ Temizlik Başarılı! Sadece bugün 21:00'dan sonra bildirenler kaldı.`);
                                                window.location.reload();
                                            } catch(e:any) { alert("Hata: " + e.message); }
                                        }}
                                        className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-4 rounded-lg shadow-md flex items-center gap-2 transition-transform hover:scale-105 text-xs tracking-widest border border-red-500"
                                    >
                                        <span className="text-lg">🎯</span> PAZAR 21:00 ÖNCESİNİ TEMİZLE
                                    </button>
                                    <button onClick={() => mazeretleriExceleIndir(gelecekHaftaNo)} className="bg-emerald-600 hover:bg-emerald-500 text-white font-black py-2 px-4 rounded-lg shadow-md flex items-center gap-2 transition-transform hover:scale-105 text-xs tracking-widest border border-emerald-500">
                                        <span className="text-lg">📥</span> MAZERETLERİ EXCEL İNDİR
                                    </button>
                                </div>
                                <div className="space-y-4 max-h-[600px] overflow-y-auto custom-scrollbar pr-2">
                                    {gelecekHaftaMazeretleri.length === 0 ? (
                                        <div className="text-center text-slate-500 font-bold py-6 bg-slate-900 rounded-lg border border-slate-700">Seçili hafta için henüz mazeret bildiren yok.</div>
                                    ) : (
                                        gelecekHaftaMazeretleri.map((m: any, i: number) => {
                                            let durumSinif = "border-slate-700 bg-slate-900";
                                            let durumIkon = "❓";
                                            let durumText = "KISMİ MÜSAİT";
                                            if (m.detaylar?.mod === 'uzun_sureli') {
                                                durumSinif = "border-purple-600/60 bg-purple-950/30";
                                                durumIkon = m.detaylar?.neden === 'saglik' ? "🏥" : (m.detaylar?.neden === 'sehir_disi' ? "✈️" : "🗓️");
                                                durumText = m.detaylar?.uzunMod === 'suresiz'
                                                    ? "İKİNCİ BİLDİRİME KADAR YOK"
                                                    : `UZUN SÜRELİ (${m.detaylar?.baslangicHafta || gelecekHaftaNo}-${m.detaylar?.bitisHafta || gelecekHaftaNo}. HAFTA)`;
                                            } else if (m.detaylar?.mod === 'yok' || m.komple_yok) { 
                                                durumSinif = "border-red-900/50 bg-red-950/20"; 
                                                durumIkon = "⛔"; 
                                                durumText = "GÖREV İSTEMİYOR"; 
                                            } else if (m.detaylar?.mod === 'full') { 
                                                durumSinif = "border-emerald-900/50 bg-emerald-950/20"; 
                                                durumIkon = "✅"; 
                                                durumText = "TÜM HAFTA MÜSAİT"; 
                                            } else if (m.detaylar?.mod === 'secmeli') {
                                                durumSinif = "border-blue-900/50 bg-blue-950/20";
                                                durumIkon = "📅";
                                                durumText = "GÜN/SAAT SEÇTİ";
                                            }
                                            const gunIsimleri: Record<string, string> = {
                                                pazartesi: 'Pazartesi', sali: 'Salı', carsamba: 'Çarşamba', 
                                                persembe: 'Perşembe', cuma: 'Cuma', cumartesi: 'Cumartesi', pazar: 'Pazar'
                                            };
                                            return (
                                                <div key={i} className={`p-5 rounded-xl border-2 ${durumSinif} shadow-lg`}>
                                                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-700/50 pb-3 mb-3 gap-3">
                                                        <div>
                                                            <div className="font-black text-white uppercase text-base">{m.isim}</div>
                                                            <div className="text-xs text-slate-400 font-mono mt-1">SİCİL: {m.komiser_id} | BİLDİRİM: <span className="text-slate-300">{m.created_at ? new Date(m.created_at).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '-'}</span></div>
                                                        </div>
                                                        <div className="flex shrink-0">
                                                            <span className="flex items-center gap-2 bg-slate-950 px-4 py-2 rounded-lg text-xs font-black tracking-widest border border-slate-800 shadow-inner">
                                                                <span className="text-xl">{durumIkon}</span> {durumText}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-3">
                                                        {m.detaylar?.mod === 'uzun_sureli' && (
                                                            <div className="bg-purple-950/50 border border-purple-500/50 rounded-xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                                                <div className="space-y-1">
                                                                    <div className="text-xs font-black text-purple-200 uppercase tracking-wider">
                                                                        {m.detaylar?.neden === 'saglik'
                                                                            ? '🏥 SAĞLIK / AMELİYAT / RAPORLU'
                                                                            : m.detaylar?.neden === 'sehir_disi'
                                                                            ? '✈️ ŞEHİR DIŞI / YURT DIŞI / SEYAHAT'
                                                                            : m.detaylar?.neden === 'is_gorev'
                                                                            ? '💼 İŞ / RESMİ GÖREV'
                                                                            : '📌 UZUN SÜRELİ MAZERET'}
                                                                    </div>
                                                                    <div className="text-[11px] font-bold text-slate-300">
                                                                        {m.detaylar?.uzunMod === 'suresiz'
                                                                            ? '🛑 İkinci bir bildirime kadar görev alamayacak'
                                                                            : `🗓️ Kapsam: ${m.detaylar?.baslangicHafta || gelecekHaftaNo}. Hafta - ${m.detaylar?.bitisHafta || gelecekHaftaNo}. Hafta arası (${m.detaylar?.toplamHafta || 1} Hafta)`}
                                                                    </div>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={async () => {
                                                                        if (!window.confirm(`${m.isim} isimli komiserin ${gelecekHaftaNo}. Hafta ve sonrasındaki uzun süreli mazeret kaydını kaldırmak istiyor musunuz?`)) return;
                                                                        const { error } = await supabase
                                                                            .from('mazeretler')
                                                                            .delete()
                                                                            .eq('komiser_id', m.komiser_id)
                                                                            .gte('hafta_no', gelecekHaftaNo);
                                                                        if (!error) {
                                                                            setTumMazeretler((prev) => prev.filter((x: any) => !(String(x.komiser_id) === String(m.komiser_id) && Number(x.hafta_no) >= Number(gelecekHaftaNo))));
                                                                            alert('✅ Komiserin uzun süreli mazereti kaldırıldı.');
                                                                        } else {
                                                                            alert('Hata: ' + error.message);
                                                                        }
                                                                    }}
                                                                    className="bg-red-900/70 hover:bg-red-700 text-white text-[10px] font-black px-3 py-2 rounded-lg border border-red-500/60 shrink-0 tracking-wider"
                                                                >
                                                                    🗑️ MAZERETİ KALDIR
                                                                </button>
                                                            </div>
                                                        )}
                                                        {m.detaylar?.mod === 'full' && (
                                                            <div className="flex flex-wrap gap-2">
                                                                {m.detaylar?.genelMerkez && <span className="bg-emerald-900/80 text-emerald-300 text-xs font-bold px-3 py-1.5 rounded shadow-sm">📍 MERKEZ MÜSAİT</span>}
                                                                {m.detaylar?.genelDeplasman && <span className="bg-emerald-900/80 text-emerald-300 text-xs font-bold px-3 py-1.5 rounded shadow-sm">🚌 DEPLASMAN MÜSAİT</span>}
                                                            </div>
                                                        )}
                                                        {m.detaylar?.mod === 'secmeli' && m.detaylar?.gunler && (
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                                                {Object.keys(gunIsimleri).map((gKey) => {
                                                                    const g = m.detaylar.gunler[gKey];
                                                                    if (!g || !g.active) return null;
                                                                    return (
                                                                        <div key={gKey} className="bg-slate-950 border border-slate-700 rounded-lg p-3 flex flex-col gap-2 shadow-inner">
                                                                            <div className="font-black text-blue-400 text-sm uppercase tracking-widest border-b border-slate-800 pb-1">{gunIsimleri[gKey]}</div>
                                                                            <div className="flex justify-between items-center">
                                                                                <span className="text-xs font-mono text-white bg-slate-800 px-2 py-1 rounded">
                                                                                    {g.tumGun ? 'TÜM GÜN' : `${g.baslangic} - ${g.bitis}`}
                                                                                </span>
                                                                                <div className="flex gap-1">
                                                                                    {g.merkez && <span className="bg-slate-700 text-slate-300 text-[10px] font-bold px-2 py-1 rounded" title="Merkez">MRK</span>}
                                                                                    {g.deplasman && <span className="bg-slate-700 text-slate-300 text-[10px] font-bold px-2 py-1 rounded" title="Deplasman">DEP</span>}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    )
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>
                                                    {m.aciklama && (
                                                        <div className="mt-4 text-sm text-amber-200 bg-amber-950/30 p-3 rounded-lg border-l-4 border-amber-500 font-serif shadow-inner">
                                                            <span className="font-black uppercase text-amber-500 mr-2 tracking-widest">ÖZEL NOT:</span>
                                                            "{m.aciklama}"
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl relative overflow-hidden group">
                        <div className="absolute -right-4 -top-4 text-7xl opacity-5 grayscale group-hover:scale-110 transition-transform">🗄️</div>
                        <button onClick={() => setKategoriSicilAcik(!kategoriSicilAcik)} className="w-full flex justify-between items-center group focus:outline-none relative z-10">
                            <div className="flex items-center gap-2 text-left">
                                <span className="text-2xl">🗄️</span>
                                <div>
                                    <h2 className="text-white font-black text-lg uppercase tracking-widest group-hover:text-blue-400 transition-colors">KOMİSER SİCİL VE ARŞİV DOSYASI</h2>
                                    <p className="text-xs text-slate-400 font-bold">Geçmiş Maçlar, Raporlar ve Performans</p>
                                </div>
                            </div>
                            <span className={`text-2xl text-slate-500 transition-transform ${kategoriSicilAcik ? 'rotate-180' : ''}`}>▼</span>
                        </button>
                                                {kategoriSicilAcik && (
                            <div className="mt-4 pt-4 border-t border-slate-700 animate-fade-in-down relative z-10">
                                <div className="flex justify-end mb-4 border-b border-slate-700 pb-4">
                                    <button onClick={komiserListesiniExceleIndir} className="bg-blue-600 hover:bg-blue-500 text-white font-black py-2 px-4 rounded-lg shadow-md flex items-center gap-2 transition-transform hover:scale-105 text-xs tracking-widest border border-blue-500">
                                        <span className="text-lg">📥</span> TÜM LİSTEYİ EXCEL OLARAK İNDİR
                                    </button>
                                </div>
                                <div className="mb-4">
                                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Saha Komiseri Seçin</label>
                                    <select 
                                        value={seciliSicilKomiserId} 
                                        onChange={(e) => setSeciliSicilKomiserId(e.target.value)} 
                                        className="w-full bg-slate-900 text-white border border-slate-600 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-blue-500 font-bold cursor-pointer"
                                    >
                                        <option value="">-- Komiser Arşivini Görüntüle --</option>
                                        {tumKomiserler.sort((a,b) => String(a?.ad_soyad || '').localeCompare(String(b?.ad_soyad || ''), 'tr-TR')).map(k => (
                                            <option key={`arsiv-${k.komiser_id}`} value={k.komiser_id}>{k.ad_soyad} ({k.komiser_id})</option>
                                        ))}
                                    </select>
                                </div>
                                {seciliSicilKomiserId && (
                                    <div className="space-y-4 max-h-[500px] overflow-y-auto custom-scrollbar pr-2 mt-4">
                                        {(() => {
                                            const kM = sezonlukMaclar.filter(m => String(m.komiser_id) === String(seciliSicilKomiserId)).sort(siralamaFiltresi).reverse();
                                            if (kM.length === 0) return <div className="text-center text-slate-500 py-4 bg-slate-900 rounded-lg">Bu komiserin sistemde kayıtlı maçı bulunmuyor.</div>;
                                            
                                            const o = kM.filter(m=>m.olay_durumu==='olaysiz' && m.skor_girildi).length;
                                            const t = kM.filter(m=>m.olay_durumu==='teknik_olay' && m.skor_girildi).length;
                                            const e = kM.filter(m=>m.olay_durumu==='emniyetlik_olay' && m.skor_girildi).length;
                                            
                                            return (
                                                <>
                                                    <div className="grid grid-cols-4 gap-2 mb-4">
                                                        <div className="bg-slate-900 p-2 rounded text-center border border-slate-700"><div className="text-[10px] text-slate-500 font-bold uppercase mb-1">Toplam</div><div className="font-black text-lg text-white">{kM.length}</div></div>
                                                        <div className="bg-slate-900 p-2 rounded text-center border border-emerald-900/50"><div className="text-[10px] text-emerald-500 font-bold uppercase mb-1">Olaysız</div><div className="font-black text-lg text-emerald-400">{o}</div></div>
                                                        <div className="bg-slate-900 p-2 rounded text-center border border-amber-900/50"><div className="text-[10px] text-amber-500 font-bold uppercase mb-1">Teknik</div><div className="font-black text-lg text-amber-400">{t}</div></div>
                                                        <div className="bg-slate-900 p-2 rounded text-center border border-red-900/50"><div className="text-[10px] text-red-500 font-bold uppercase mb-1">Emniyet</div><div className="font-black text-lg text-red-400">{e}</div></div>
                                                    </div>
                                                    {kM.map(mac => {
                                                        let borderC = "border-slate-700";
                                                        let ikon = "📄";
                                                        if(mac.olay_durumu==='emniyetlik_olay') {borderC="border-red-900"; ikon="🚨";}
                                                        else if(mac.olay_durumu==='teknik_olay') {borderC="border-amber-900"; ikon="⚠️";}
                                                        else if(mac.olay_durumu==='olaysiz') {borderC="border-emerald-900"; ikon="✅";}
                                                        if(!mac.skor_girildi) {borderC="border-slate-700"; ikon="⏳";}
                                                                                                            return (
                                                            <div key={mac.id} className={`bg-slate-900 border ${borderC} p-3 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-3`}>
                                                                <div className="flex-1">
                                                                    <div className="flex items-center gap-2 mb-1">
                                                                        <span className="text-sm">{ikon}</span>
                                                                        <span className="bg-slate-800 text-slate-300 text-[9px] font-black px-2 py-0.5 rounded uppercase">{mac.kategori_adi}</span>
                                                                        <span className="text-slate-500 text-[10px] font-mono">{guvenliTarih(mac.tarih)}</span>
                                                                    </div>
                                                                    <div className="text-white text-xs font-bold uppercase line-clamp-1">{mac.ev_sahibi} vs {mac.misafir_takim}</div>
                                                                </div>
                                                                {mac.skor_girildi && detayliRaporGosterilirMi(mac.kategori_adi) && parseDetay(mac.tff_rapor_detaylari)?.detayli_kaydedildi && (
                                                                    <button onClick={() => setTamEkranRaporMac(mac)} className="bg-blue-900/50 hover:bg-blue-800 text-blue-300 px-3 py-1.5 rounded text-[10px] font-bold transition-colors shrink-0">RAPORU GÖR</button>
                                                                )}
                                                            </div>
                                                        )
                                                    })}
                                                </>
                                            )
                                        })()}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}