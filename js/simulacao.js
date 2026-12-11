/* ==========================================================
   SOU + BLU – Simulador de Troco [OTIMIZADO]
   ========================================================== */

window.SimulacaoTroco = {
  PARCELAS: 22,

  // Tabelas de Fatores (mantidas para referência do negócio)
  TABELAS: (() => {
    return [
      { grupo: "AMIGOZ — GOV MG RCC", id: "AMIGOZ_GOVMG_RCC_450_100", label: "AMIGOZ GOV MG RCC TX 4,50 — 100%", code: "100%", fator: 0.0450000000, taxa: 0.045, pct: 1.0 },
      { grupo: "AMIGOZ — GOV MG RCC", id: "AMIGOZ_GOVMG_RCC_425_85", label: "AMIGOZ GOV MG RCC TX 4,25 — 85%", code: "85%", fator: 0.0500000000, taxa: 0.0425, pct: 0.85 },
      { grupo: "AMIGOZ — GOV MG RCC", id: "AMIGOZ_GOVMG_RCC_399_65", label: "AMIGOZ GOV MG RCC TX 3,99 — 65%", code: "65%", fator: 0.0613846154, taxa: 0.039900000000000005, pct: 0.65 },
      { grupo: "AMIGOZ — GOV MG RCC", id: "AMIGOZ_GOVMG_RCC_375_50", label: "AMIGOZ GOV MG RCC TX 3,75 — 50%", code: "50%", fator: 0.0750000000, taxa: 0.0375, pct: 0.5 },
      { grupo: "AMIGOZ — GOV MG RCC", id: "AMIGOZ_GOVMG_RCC_350_45", label: "AMIGOZ GOV MG RCC TX 3,50 — 45%", code: "45%", fator: 0.0777777778, taxa: 0.035, pct: 0.45 },
      { grupo: "AMIGOZ — GOV MG RMC", id: "AMIGOZ_GOVMG_RMC_450_100", label: "AMIGOZ GOV MG RMC TX 4,50 — 100%", code: "100%", fator: 0.0450000000, taxa: 0.045, pct: 1.0 },
      { grupo: "AMIGOZ — GOV MG RMC", id: "AMIGOZ_GOVMG_RMC_425_85", label: "AMIGOZ GOV MG RMC TX 4,25 — 85%", code: "85%", fator: 0.0500000000, taxa: 0.0425, pct: 0.85 },
      { grupo: "AMIGOZ — GOV MG RMC", id: "AMIGOZ_GOVMG_RMC_399_65", label: "AMIGOZ GOV MG RMC TX 3,99 — 65%", code: "65%", fator: 0.0613846154, taxa: 0.039900000000000005, pct: 0.65 },
      { grupo: "AMIGOZ — GOV MG RMC", id: "AMIGOZ_GOVMG_RMC_375_50", label: "AMIGOZ GOV MG RMC TX 3,75 — 50%", code: "50%", fator: 0.0750000000, taxa: 0.0375, pct: 0.5 },
      { grupo: "AMIGOZ — GOV MG RMC", id: "AMIGOZ_GOVMG_RMC_350_45", label: "AMIGOZ GOV MG RMC TX 3,50 — 45%", code: "45%", fator: 0.0777777778, taxa: 0.035, pct: 0.45 },
      { grupo: "AMIGOZ — GOV PB RMC", id: "AMIGOZ_GOVPB_RMC_500_100", label: "AMIGOZ GOV PB RMC TX 5,00 — 100%", code: "100%", fator: 0.0500000000, taxa: 0.05, pct: 1.0 },
      { grupo: "AMIGOZ — GOV PB RMC", id: "AMIGOZ_GOVPB_RMC_450_85", label: "AMIGOZ GOV PB RMC TX 4,50 — 85%", code: "85%", fator: 0.0529411765, taxa: 0.045, pct: 0.85 },
      { grupo: "AMIGOZ — GOV PB RMC", id: "AMIGOZ_GOVPB_RMC_398_55", label: "AMIGOZ GOV PB RMC TX 3,98 — 55%", code: "55%", fator: 0.0723636364, taxa: 0.0398, pct: 0.55 },
      { grupo: "AMIGOZ — GOV PB RMC", id: "AMIGOZ_GOVPB_RMC_375_35", label: "AMIGOZ GOV PB RMC TX 3,75 — 35%", code: "35%", fator: 0.1071428571, taxa: 0.0375, pct: 0.35 },
      { grupo: "AMIGOZ — GOV PB RMC", id: "AMIGOZ_GOVPB_RMC_350_12", label: "AMIGOZ GOV PB RMC TX 3,50 — 12%", code: "12%", fator: 0.2916666667, taxa: 0.035, pct: 0.12 },
      { grupo: "AMIGOZ — GOV SP RMC", id: "AMIGOZ_GOVSP_RMC_450_100", label: "AMIGOZ GOV SP RMC TX 4,50 — 100%", code: "100%", fator: 0.0450000000, taxa: 0.045, pct: 1.0 },
      { grupo: "AMIGOZ — GOV SP RMC", id: "AMIGOZ_GOVSP_RMC_398_85", label: "AMIGOZ GOV SP RMC TX 3,98 — 85%", code: "85%", fator: 0.0468235294, taxa: 0.0398, pct: 0.85 },
      { grupo: "AMIGOZ — GOV SP RMC", id: "AMIGOZ_GOVSP_RMC_375_55", label: "AMIGOZ GOV SP RMC TX 3,75 — 55%", code: "55%", fator: 0.0681818182, taxa: 0.0375, pct: 0.55 },
      { grupo: "AMIGOZ — GOV SP RMC", id: "AMIGOZ_GOVSP_RMC_350_35", label: "AMIGOZ GOV SP RMC TX 3,50 — 35%", code: "35%", fator: 0.1000000000, taxa: 0.035, pct: 0.35 },
      { grupo: "AMIGOZ — GOV SP RMC", id: "AMIGOZ_GOVSP_RMC_325_12", label: "AMIGOZ GOV SP RMC TX 3,25 — 12%", code: "12%", fator: 0.2708333333, taxa: 0.0325, pct: 0.12 },
      { grupo: "AMIGOZ — GOV SP CELETISTA RMC", id: "AMIGOZ_GOVSPCELETISTA_RMC_500_100", label: "AMIGOZ GOV SP CELETISTA RMC TX 5,00 — 100%", code: "100%", fator: 0.0500000000, taxa: 0.05, pct: 1.0 },
      { grupo: "AMIGOZ — GOV SP CELETISTA RCC", id: "AMIGOZ_GOVSPCELETISTA_RCC_500_100", label: "AMIGOZ GOV SP CELETISTA RCC TX 5,00 — 100%", code: "100%", fator: 0.0500000000, taxa: 0.05, pct: 1.0 },
      { grupo: "AMIGOZ — GOV SP RCC", id: "AMIGOZ_GOVSP_RCC_450_100", label: "AMIGOZ GOV SP RCC TX 4,50 — 100%", code: "100%", fator: 0.0450000000, taxa: 0.045, pct: 1.0 },
      { grupo: "AMIGOZ — GOV SP RCC", id: "AMIGOZ_GOVSP_RCC_398_85", label: "AMIGOZ GOV SP RCC TX 3,98 — 85%", code: "85%", fator: 0.0468235294, taxa: 0.0398, pct: 0.85 },
      { grupo: "AMIGOZ — GOV SP RCC", id: "AMIGOZ_GOVSP_RCC_375_55", label: "AMIGOZ GOV SP RCC TX 3,75 — 55%", code: "55%", fator: 0.0681818182, taxa: 0.0375, pct: 0.55 },
      { grupo: "AMIGOZ — GOV SP RCC", id: "AMIGOZ_GOVSP_RCC_350_35", label: "AMIGOZ GOV SP RCC TX 3,50 — 35%", code: "35%", fator: 0.1000000000, taxa: 0.035, pct: 0.35 },
      { grupo: "AMIGOZ — GOV SP RCC", id: "AMIGOZ_GOVSP_RCC_325_12", label: "AMIGOZ GOV SP RCC TX 3,25 — 12%", code: "12%", fator: 0.2708333333, taxa: 0.0325, pct: 0.12 },
      { grupo: "AMIGOZ — GOV ES RCC", id: "AMIGOZ_GOVES_RCC_350_35", label: "AMIGOZ GOV ES RCC TX 3,50 — 35%", code: "35%", fator: 0.1000000000, taxa: 0.035, pct: 0.35 },
      { grupo: "AMIGOZ — GOV ES RCC", id: "AMIGOZ_GOVES_RCC_246_12", label: "AMIGOZ GOV ES RCC TX 2,46 — 12%", code: "12%", fator: 0.2050000000, taxa: 0.0246, pct: 0.12 },
      { grupo: "AMIGOZ — GOV PI RMC", id: "AMIGOZ_GOVPI_RMC_479_80", label: "AMIGOZ GOV PI RMC TX 4,79 — 80%", code: "80%", fator: 0.0598750000, taxa: 0.0479, pct: 0.8 },
      { grupo: "AMIGOZ — GOV PI RCC", id: "AMIGOZ_GOVPI_RCC_479_80", label: "AMIGOZ GOV PI RCC TX 4,79 — 80%", code: "80%", fator: 0.0598750000, taxa: 0.0479, pct: 0.8 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_399_100", label: "NEO GOV SP RCC TX 3,99 — 100%", code: "100%", fator: 0.0399000000, taxa: 0.039900000000000005, pct: 1.0 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_379_80", label: "NEO GOV SP RCC TX 3,79 — 80%", code: "80%", fator: 0.0473750000, taxa: 0.0379, pct: 0.8 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_359_65", label: "NEO GOV SP RCC TX 3,59 — 65%", code: "65%", fator: 0.0552307692, taxa: 0.0359, pct: 0.65 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_339_50", label: "NEO GOV SP RCC TX 3,39 — 50%", code: "50%", fator: 0.0678000000, taxa: 0.0339, pct: 0.5 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_319_30", label: "NEO GOV SP RCC TX 3,19 — 30%", code: "30%", fator: 0.1063333333, taxa: 0.0319, pct: 0.3 },
      { grupo: "NEO — GOV SP RCC", id: "NEO_GOVSP_RCC_299_12", label: "NEO GOV SP RCC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_399_100", label: "NEO GOV PR RCC TX 3,99 — 100%", code: "100%", fator: 0.0399000000, taxa: 0.039900000000000005, pct: 1.0 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_379_80", label: "NEO GOV PR RCC TX 3,79 — 80%", code: "80%", fator: 0.0473750000, taxa: 0.0379, pct: 0.8 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_359_65", label: "NEO GOV PR RCC TX 3,59 — 65%", code: "65%", fator: 0.0552307692, taxa: 0.0359, pct: 0.65 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_339_50", label: "NEO GOV PR RCC TX 3,39 — 50%", code: "50%", fator: 0.0678000000, taxa: 0.0339, pct: 0.5 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_319_30", label: "NEO GOV PR RCC TX 3,19 — 30%", code: "30%", fator: 0.1063333333, taxa: 0.0319, pct: 0.3 },
      { grupo: "NEO — GOV PR RCC", id: "NEO_GOVPR_RCC_299_12", label: "NEO GOV PR RCC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_419_83", label: "NEO PREF SP RCC TX 4,19 — 83%", code: "83%", fator: 0.0504819277, taxa: 0.04190000000000001, pct: 0.83 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_399_73", label: "NEO PREF SP RCC TX 3,99 — 73%", code: "73%", fator: 0.0546575342, taxa: 0.039900000000000005, pct: 0.73 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_379_63", label: "NEO PREF SP RCC TX 3,79 — 63%", code: "63%", fator: 0.0601587302, taxa: 0.0379, pct: 0.63 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_359_53", label: "NEO PREF SP RCC TX 3,59 — 53%", code: "53%", fator: 0.0677358491, taxa: 0.0359, pct: 0.53 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_339_43", label: "NEO PREF SP RCC TX 3,39 — 43%", code: "43%", fator: 0.0788372093, taxa: 0.0339, pct: 0.43 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_319_23", label: "NEO PREF SP RCC TX 3,19 — 23%", code: "23%", fator: 0.1386956522, taxa: 0.0319, pct: 0.23 },
      { grupo: "NEO — PREF SP RCC", id: "NEO_PREFSP_RCC_299_12", label: "NEO PREF SP RCC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_419_83", label: "NEO GOV MA RCC TX 4,19 — 83%", code: "83%", fator: 0.0504819277, taxa: 0.04190000000000001, pct: 0.83 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_399_73", label: "NEO GOV MA RCC TX 3,99 — 73%", code: "73%", fator: 0.0546575342, taxa: 0.039900000000000005, pct: 0.73 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_379_63", label: "NEO GOV MA RCC TX 3,79 — 63%", code: "63%", fator: 0.0601587302, taxa: 0.0379, pct: 0.63 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_359_53", label: "NEO GOV MA RCC TX 3,59 — 53%", code: "53%", fator: 0.0677358491, taxa: 0.0359, pct: 0.53 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_339_43", label: "NEO GOV MA RCC TX 3,39 — 43%", code: "43%", fator: 0.0788372093, taxa: 0.0339, pct: 0.43 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_319_23", label: "NEO GOV MA RCC TX 3,19 — 23%", code: "23%", fator: 0.1386956522, taxa: 0.0319, pct: 0.23 },
      { grupo: "NEO — GOV MA RCC", id: "NEO_GOVMA_RCC_299_12", label: "NEO GOV MA RCC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_419_83", label: "NEO GOV MA RMC TX 4,19 — 83%", code: "83%", fator: 0.0504819277, taxa: 0.04190000000000001, pct: 0.83 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_399_73", label: "NEO GOV MA RMC TX 3,99 — 73%", code: "73%", fator: 0.0546575342, taxa: 0.039900000000000005, pct: 0.73 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_379_63", label: "NEO GOV MA RMC TX 3,79 — 63%", code: "63%", fator: 0.0601587302, taxa: 0.0379, pct: 0.63 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_359_53", label: "NEO GOV MA RMC TX 3,59 — 53%", code: "53%", fator: 0.0677358491, taxa: 0.0359, pct: 0.53 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_339_43", label: "NEO GOV MA RMC TX 3,39 — 43%", code: "43%", fator: 0.0788372093, taxa: 0.0339, pct: 0.43 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_319_23", label: "NEO GOV MA RMC TX 3,19 — 23%", code: "23%", fator: 0.1386956522, taxa: 0.0319, pct: 0.23 },
      { grupo: "NEO — GOV MA RMC", id: "NEO_GOVMA_RMC_299_12", label: "NEO GOV MA RMC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_419_83", label: "NEO PREF SP RMC TX 4,19 — 83%", code: "83%", fator: 0.0504819277, taxa: 0.04190000000000001, pct: 0.83 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_399_73", label: "NEO PREF SP RMC TX 3,99 — 73%", code: "73%", fator: 0.0546575342, taxa: 0.039900000000000005, pct: 0.73 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_379_63", label: "NEO PREF SP RMC TX 3,79 — 63%", code: "63%", fator: 0.0601587302, taxa: 0.0379, pct: 0.63 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_359_53", label: "NEO PREF SP RMC TX 3,59 — 53%", code: "53%", fator: 0.0677358491, taxa: 0.0359, pct: 0.53 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_339_43", label: "NEO PREF SP RMC TX 3,39 — 43%", code: "43%", fator: 0.0788372093, taxa: 0.0339, pct: 0.43 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_319_23", label: "NEO PREF SP RMC TX 3,19 — 23%", code: "23%", fator: 0.1386956522, taxa: 0.0319, pct: 0.23 },
      { grupo: "NEO — PREF SP RMC", id: "NEO_PREFSP_RMC_299_12", label: "NEO PREF SP RMC TX 2,99 — 12%", code: "12%", fator: 0.2491666667, taxa: 0.029900000000000003, pct: 0.12 },
      { grupo: "AKI — PREF RJ RCC", id: "AKI_PREFRJ_RCC_P5_30", label: "AKI PREF RJ RCC P5 — 30%", code: "30%", fator: 0.1499666667, taxa: 0.04499, pct: 0.3 },
      { grupo: "AKI — SIAPE RCC", id: "AKI_SIAPE_RCC_F12_70", label: "AKI SIAPE RCC F12 — 70%", code: "70%", fator: 0.0642714286, taxa: 0.04499, pct: 0.7 },
      { grupo: "AKI — SIAPE RCC", id: "AKI_SIAPE_RCC_F13_60", label: "AKI SIAPE RCC F13 — 60%", code: "60%", fator: 0.0749833333, taxa: 0.04499, pct: 0.6 },
      { grupo: "AKI — SIAPE RCC", id: "AKI_SIAPE_RCC_F14_50", label: "AKI SIAPE RCC F14 — 50%", code: "50%", fator: 0.0899800000, taxa: 0.04499, pct: 0.5 },
      { grupo: "AKI — SIAPE RCC", id: "AKI_SIAPE_RCC_F15_45", label: "AKI SIAPE RCC F15 — 45%", code: "45%", fator: 0.0999777778, taxa: 0.04499, pct: 0.45 },
      { grupo: "AKI — SIAPE RCC", id: "AKI_SIAPE_RCC_F16_35", label: "AKI SIAPE RCC F16 — 35%", code: "35%", fator: 0.1285428571, taxa: 0.04499, pct: 0.35 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F11_88", label: "AKI SIAPE RMC F11 — 88%", code: "88%", fator: 0.0511250000, taxa: 0.04499, pct: 0.88 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F12_70", label: "AKI SIAPE RMC F12 — 70%", code: "70%", fator: 0.0642714286, taxa: 0.04499, pct: 0.7 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F13_60", label: "AKI SIAPE RMC F13 — 60%", code: "60%", fator: 0.0749833333, taxa: 0.04499, pct: 0.6 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F14_50", label: "AKI SIAPE RMC F14 — 50%", code: "50%", fator: 0.0899800000, taxa: 0.04499, pct: 0.5 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F15_45", label: "AKI SIAPE RMC F15 — 45%", code: "45%", fator: 0.0999777778, taxa: 0.04499, pct: 0.45 },
      { grupo: "AKI — SIAPE RMC", id: "AKI_SIAPE_RMC_F16_35", label: "AKI SIAPE RMC F16 — 35%", code: "35%", fator: 0.1285428571, taxa: 0.04499, pct: 0.35 }
    ];
  })(),

  // Formatação robusta de moeda
  fmt: (v) => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),

  getTabela: (id) => window.SimulacaoTroco.TABELAS.find(t => t.id === id) || null,

  // Parse flexível: aceita "800", "800,50", "1.250,50" ou "1250.50"
  parseMoney(raw) {
    const s = String(raw ?? '').trim().replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    if (s.includes(',')) {
      return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
    }
    return parseFloat(s) || 0;
  },

  // Cálculo preciso (utilizando arredondamento matemático padrão)
  calcular(parcela, tabelaId, margemAdicional) {
    const p = this.parseMoney(parcela);
    const margem = this.parseMoney(margemAdicional);
    const tab = this.getTabela(tabelaId);

    if (!p || !tab?.fator) {
      return { saldoDevedor: 0, saldoLiberado: 0, margemLiberada: 0, troco: 0, tabela: tab };
    }

    const saldoDevedor = p * this.PARCELAS;
    const saldoLiberado = p / tab.fator;
    const margemLiberada = margem > 0 ? (margem / tab.fator) : 0;
    const troco = saldoLiberado - saldoDevedor + margemLiberada;

    return {
      saldoDevedor: saldoDevedor.toFixed(2),
      saldoLiberado: saldoLiberado.toFixed(2),
      margemLiberada: margemLiberada.toFixed(2),
      troco: troco.toFixed(2),
      tabela: tab
    };
  },

  fillSelect(selectEl, defaultId, filterText) {
    if (!selectEl) return;
    const prevVal = defaultId !== undefined ? defaultId : (selectEl.value || '');
    const q = String(filterText || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const grupos = [...new Set(this.TABELAS.map(t => t.grupo))];

    // EXCECAO (NCDT_096-999_EXCECAO) não tem fator — some do select.
    const usavel = (t) => {
      if (!t || !t.fator || /EXCEC/i.test(String(t.id || '') + String(t.label || ''))) return false;
      if (!q) return true;
      const hay = `${t.grupo} ${t.label} ${t.code}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return q.split(/\s+/).every(tok => hay.includes(tok));
    };

    const matching = this.TABELAS.filter(usavel);
    const groupsHtml = grupos.map(gk => {
      const itens = matching.filter(t => t.grupo === gk);
      if (!itens.length) return '';
      return `<optgroup label="${gk}">${itens.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}</optgroup>`;
    }).join('');

    const placeholder = matching.length
      ? (q ? `Selecione (${matching.length} encontrada${matching.length > 1 ? 's' : ''})` : 'Selecione a tabela')
      : 'Nenhuma tabela encontrada';

    selectEl.innerHTML = `<option value="">${placeholder}</option>${groupsHtml}`;

    if (prevVal && matching.some(t => t.id === prevVal)) {
      selectEl.value = prevVal;
    } else if (q && matching.length === 1) {
      selectEl.value = matching[0].id;
    }
  },

  _pulseValue(el) {
    if (!el) return;
    el.classList.remove('is-popping');
    void el.offsetWidth;
    el.classList.add('is-popping');
  },

  _renderPair(inputs, outputs, heroEl, extraRowEl) {
    if (!inputs.parcela || !inputs.tabela) return;
    const r = this.calcular(inputs.parcela.value, inputs.tabela.value, inputs.margem?.value);
    const dev = parseFloat(r.saldoDevedor) || 0;
    const lib = parseFloat(r.saldoLiberado) || 0;
    const mLib = parseFloat(r.margemLiberada) || 0;
    const trocoNum = parseFloat(r.troco) || 0;
    const hasCalc = dev > 0 && lib > 0;

    if (outputs.devedor) outputs.devedor.textContent = dev > 0 ? this.fmt(dev) : '—';
    if (outputs.liberado) outputs.liberado.textContent = lib > 0 ? this.fmt(lib) : '—';
    if (outputs.margemLib) outputs.margemLib.textContent = mLib > 0 ? this.fmt(mLib) : '—';

    if (extraRowEl) {
      extraRowEl.classList.toggle('is-visible', mLib > 0);
      extraRowEl.classList.toggle('sim-troco-row--hidden', !(mLib > 0));
    }

    if (outputs.troco) {
      const nextText = hasCalc ? this.fmt(trocoNum) : '—';
      if (outputs.troco.textContent !== nextText) {
        outputs.troco.textContent = nextText;
        if (hasCalc) this._pulseValue(outputs.troco);
      }
    }

    if (heroEl) {
      heroEl.classList.toggle('is-negative', hasCalc && trocoNum < 0);
      heroEl.classList.toggle('is-ready', hasCalc && trocoNum >= 0);
    }

    if (outputs.hint) {
      if (r.tabela) {
        const taxaPct = ((r.tabela.taxa || 0) * 100).toFixed(2).replace('.', ',');
        outputs.hint.innerHTML = `<span class="sim-hint-chip">Fator <strong>${Number(r.tabela.fator).toFixed(4)}</strong></span><span class="sim-hint-chip">Taxa <strong>${taxaPct}%</strong></span><span class="sim-hint-chip">${r.tabela.code}</span>`;
      } else {
        outputs.hint.innerHTML = '<span class="sim-hint-empty">Informe a parcela e escolha a tabela para calcular.</span>';
      }
    }
  },

  render() {
    this._renderPair(
      {
        parcela: document.getElementById('simParcela'),
        tabela: document.getElementById('simTabela'),
        margem: document.getElementById('simMargemAdicional')
      },
      {
        devedor: document.getElementById('simSaldoDevedor'),
        liberado: document.getElementById('simSaldoLiberado'),
        margemLib: document.getElementById('simMargemLiberada'),
        troco: document.getElementById('simTrocoValor'),
        hint: document.getElementById('simTabelaHint')
      },
      document.querySelector('#secSimulacao .sim-troco-result'),
      document.querySelector('#secSimulacao .sim-troco-row--full')
    );

    this._renderPair(
      {
        parcela: document.getElementById('simFabParcela'),
        tabela: document.getElementById('simFabTabela'),
        margem: document.getElementById('simFabMargem')
      },
      {
        devedor: document.getElementById('simFabSaldoDevedor'),
        liberado: document.getElementById('simFabSaldoLiberado'),
        margemLib: document.getElementById('simFabMargemLiberada'),
        troco: document.getElementById('simFabTrocoValor'),
        hint: document.getElementById('simFabTabelaHint')
      },
      document.getElementById('simFabHero'),
      document.getElementById('simFabMargemRow')
    );
  },

  openFloatingWidget() {
    this.mountFloatingWidget();
    const panel = document.getElementById('simTrocoPanel');
    const backdrop = document.getElementById('simTrocoBackdrop');
    const fab = document.getElementById('simTrocoFab');
    if (!panel) return;
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    backdrop?.classList.add('is-open');
    fab?.classList.add('is-active');
    fab?.setAttribute('aria-expanded', 'true');
    this.render();
  },

  closeFloatingWidget() {
    const panel = document.getElementById('simTrocoPanel');
    const backdrop = document.getElementById('simTrocoBackdrop');
    const fab = document.getElementById('simTrocoFab');
    panel?.classList.remove('is-open');
    panel?.setAttribute('aria-hidden', 'true');
    backdrop?.classList.remove('is-open');
    fab?.classList.remove('is-active');
    fab?.setAttribute('aria-expanded', 'false');
  },

  toggleFloatingWidget() {
    const panel = document.getElementById('simTrocoPanel');
    if (panel?.classList.contains('is-open')) this.closeFloatingWidget();
    else this.openFloatingWidget();
  },

  mountFloatingWidget() {
    if (!document.body || document.getElementById('simTrocoFab')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'simTrocoBackdrop';
    backdrop.className = 'sim-troco-backdrop';

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'simTrocoFab';
    fab.className = 'sim-troco-fab';
    fab.setAttribute('aria-label', 'Abrir Simulação de Troco');
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'simTrocoPanel');
    fab.innerHTML = `
      <span class="sim-troco-fab__icon" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="4" y="2" width="16" height="20" rx="2.5"></rect>
          <line x1="8" y1="6" x2="16" y2="6"></line>
          <line x1="8" y1="10" x2="8.01" y2="10"></line>
          <line x1="12" y1="10" x2="12.01" y2="10"></line>
          <line x1="16" y1="10" x2="16.01" y2="10"></line>
          <line x1="8" y1="14" x2="8.01" y2="14"></line>
          <line x1="12" y1="14" x2="12.01" y2="14"></line>
          <line x1="16" y1="14" x2="16.01" y2="14"></line>
          <line x1="8" y1="18" x2="12" y2="18"></line>
          <line x1="16" y1="18" x2="16.01" y2="18"></line>
        </svg>
      </span>
      <span class="sim-troco-fab__label">Simular Troco</span>
    `;

    const panel = document.createElement('aside');
    panel.id = 'simTrocoPanel';
    panel.className = 'sim-troco-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Simulação de Troco');
    panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = `
      <div class="sim-troco-panel__handle" aria-hidden="true"><span></span></div>
      <div class="sim-troco-panel__head">
        <div class="sim-troco-panel__title">
          <span class="sim-troco-panel__badge-icon" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="2" width="16" height="20" rx="2.5"></rect>
              <line x1="8" y1="6" x2="16" y2="6"></line>
              <line x1="8" y1="11" x2="16" y2="11"></line>
              <line x1="8" y1="16" x2="12" y2="16"></line>
            </svg>
          </span>
          <div>
            <h3>Simulação de Troco</h3>
            <p>NEO · AMIGOZ · AKI</p>
          </div>
        </div>
        <div class="sim-troco-panel__head-actions">
          <button type="button" class="sim-troco-icon-btn" id="simFabReset" title="Limpar" aria-label="Limpar">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
          </button>
          <button type="button" class="sim-troco-icon-btn" id="simFabClose" title="Fechar" aria-label="Fechar">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>

      <div class="sim-troco-panel__body">
        <div class="sim-troco-row-2col">
          <div class="sim-troco-field">
            <label for="simFabParcela">Parcela (R$)</label>
            <div class="sim-troco-money-wrap">
              <span class="sim-troco-prefix">R$</span>
              <input type="text" id="simFabParcela" class="sim-troco-input" placeholder="0,00" value="800" inputmode="decimal" autocomplete="off"/>
            </div>
          </div>
          <div class="sim-troco-field">
            <label for="simFabMargem">Margem extra</label>
            <div class="sim-troco-money-wrap">
              <span class="sim-troco-prefix">R$</span>
              <input type="text" id="simFabMargem" class="sim-troco-input" placeholder="0,00" value="" inputmode="decimal" autocomplete="off"/>
            </div>
          </div>
        </div>

        <div class="sim-troco-field">
          <label for="simFabTabela">Tabela</label>
          <div class="sim-troco-search-wrap">
            <svg class="sim-troco-search-ico" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="search" id="simFabTabelaSearch" class="sim-troco-search" placeholder="Buscar por convênio, banco ou taxa..." autocomplete="off"/>
          </div>
          <div class="sim-troco-select-wrap">
            <select id="simFabTabela" class="sim-troco-select"></select>
          </div>
          <div id="simFabTabelaHint" class="sim-troco-hint"></div>
        </div>

        <div class="sim-troco-metrics">
          <div class="sim-troco-metric">
            <span class="sim-troco-metric__label">Saldo devedor <small>(22×)</small></span>
            <strong class="sim-troco-metric__val" id="simFabSaldoDevedor">—</strong>
          </div>
          <div class="sim-troco-metric">
            <span class="sim-troco-metric__label">Saldo liberado</span>
            <strong class="sim-troco-metric__val" id="simFabSaldoLiberado">—</strong>
          </div>
        </div>

        <div class="sim-troco-extra-row" id="simFabMargemRow">
          <span>Margem liberada (margem ÷ fator)</span>
          <strong id="simFabMargemLiberada">—</strong>
        </div>

        <div class="sim-troco-hero" id="simFabHero">
          <div class="sim-troco-hero__top">
            <span class="sim-troco-hero__label">Troco estimado</span>
            <button type="button" class="sim-troco-copy-btn" id="simFabCopy" title="Copiar resumo">
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span>Copiar</span>
            </button>
          </div>
          <div class="sim-troco-hero__value" id="simFabTrocoValor">—</div>
          <p class="sim-troco-hero__note">Consulta rápida. A tabela oficial da proposta é definida pelo Financeiro.</p>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(fab);
    document.body.appendChild(panel);

    const tabelaEl = document.getElementById('simFabTabela');
    const searchEl = document.getElementById('simFabTabelaSearch');
    const parcelaEl = document.getElementById('simFabParcela');
    const margemEl = document.getElementById('simFabMargem');

    this.fillSelect(tabelaEl, this.TABELAS[0]?.id || '');

    [tabelaEl, parcelaEl, margemEl].forEach(el => {
      el?.addEventListener('input', () => this.render());
      el?.addEventListener('change', () => this.render());
    });

    searchEl?.addEventListener('input', () => {
      this.fillSelect(tabelaEl, tabelaEl.value, searchEl.value);
      this.render();
    });

    document.getElementById('simFabReset')?.addEventListener('click', () => {
      if (parcelaEl) parcelaEl.value = '';
      if (margemEl) margemEl.value = '';
      if (searchEl) searchEl.value = '';
      this.fillSelect(tabelaEl, this.TABELAS[0]?.id || '', '');
      this.render();
      parcelaEl?.focus();
    });

    document.getElementById('simFabCopy')?.addEventListener('click', async () => {
      const btn = document.getElementById('simFabCopy');
      const r = this.calcular(parcelaEl?.value, tabelaEl?.value, margemEl?.value);
      if (!r.tabela || !(parseFloat(r.saldoLiberado) > 0)) return;
      const lines = [
        `Simulação de Troco (${r.tabela.label})`,
        `Parcela: ${this.fmt(this.parseMoney(parcelaEl?.value))}`,
        `Saldo devedor: ${this.fmt(r.saldoDevedor)}`,
        `Saldo liberado: ${this.fmt(r.saldoLiberado)}`
      ];
      if (parseFloat(r.margemLiberada) > 0) {
        lines.push(`Margem liberada: ${this.fmt(r.margemLiberada)}`);
      }
      lines.push(`Troco estimado: ${this.fmt(r.troco)}`);
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        if (btn) {
          const span = btn.querySelector('span');
          if (span) span.textContent = 'Copiado';
          btn.classList.add('is-copied');
          setTimeout(() => {
            if (span) span.textContent = 'Copiar';
            btn.classList.remove('is-copied');
          }, 1600);
        }
      } catch (_) { /* noop */ }
    });

    fab.addEventListener('click', () => this.toggleFloatingWidget());
    document.getElementById('simFabClose')?.addEventListener('click', () => this.closeFloatingWidget());
    backdrop.addEventListener('click', () => this.closeFloatingWidget());

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panel.classList.contains('is-open')) {
        this.closeFloatingWidget();
      }
    });

    document.addEventListener('click', (e) => {
      if (!panel.classList.contains('is-open')) return;
      if (panel.contains(e.target) || fab.contains(e.target)) return;
      this.closeFloatingWidget();
    });

    this.render();
  },

  init() {
    this.mountFloatingWidget();

    const tabelaEl = document.getElementById('simTabela');
    const parcelaEl = document.getElementById('simParcela');
    const margemEl = document.getElementById('simMargemAdicional');

    if (!tabelaEl) return;

    if (tabelaEl.dataset.simInit) {
      if (!tabelaEl.options || tabelaEl.options.length <= 1) this.fillSelect(tabelaEl, tabelaEl.value || this.TABELAS[0]?.id || '');
      this.render();
      return;
    }
    tabelaEl.dataset.simInit = '1';

    this.fillSelect(tabelaEl, this.TABELAS[0]?.id || '');

    [tabelaEl, parcelaEl, margemEl].forEach(el => {
      el?.addEventListener('input', () => this.render());
      el?.addEventListener('change', () => this.render());
    });

    this.render();
  }
};

(function autoBootSimulacaoTroco() {
  const boot = () => {
    try {
      if (window.SimulacaoTroco && typeof window.SimulacaoTroco.init === 'function') {
        window.SimulacaoTroco.init();
      }
    } catch (_) { /* noop */ }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
