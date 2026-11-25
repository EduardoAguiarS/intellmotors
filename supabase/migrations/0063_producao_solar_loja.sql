-- 0063: PRODUÇÃO SOLAR POR LOJA (página do kit, 25/11/2026).
-- A página do kit mostra a produção estimada com a melhor fonte disponível, nesta ordem:
--   1. solar_yield_kwh_kwp: geração medida em sistemas instalados pela loja (kWh por kWp por mês, app dos inversores);
--   2. solar_irradiance: irradiação média da cidade da loja (kWh/m² por dia, CRESESB SunData) × 30 × 80%;
--   3. sem os dois: média da região (Atlas Brasileiro de Energia Solar, INPE 2017), com a região da loja em destaque.
-- Dados públicos (aparecem no site); só adiciona colunas opcionais.
alter table stores add column if not exists solar_irradiance numeric(4, 2)
  check (solar_irradiance is null or solar_irradiance between 2 and 8);
alter table stores add column if not exists solar_yield_kwh_kwp numeric(6, 1)
  check (solar_yield_kwh_kwp is null or solar_yield_kwh_kwp between 30 and 300);
comment on column stores.solar_irradiance is 'Irradiação média da cidade (kWh/m² por dia, CRESESB SunData). Opcional.';
comment on column stores.solar_yield_kwh_kwp is 'Geração medida em sistemas da loja (kWh por kWp por mês). Opcional; tem prioridade.';
