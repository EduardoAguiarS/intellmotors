export const onlyDigits = (s: string) => s.replace(/\D/g, "");

export function formatCep(cep: string) {
  const d = onlyDigits(cep).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export type CepInfo = { street: string; district: string; city: string; state: string };

/** Consulta o ViaCEP (gratuito). Retorna null se não existir ou se o serviço falhar. */
export async function lookupCep(cep: string): Promise<CepInfo | null> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${d}/json/`, {
      next: { revalidate: 60 * 60 * 24 * 7 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (j.erro) return null;
    return { street: j.logradouro ?? "", district: j.bairro ?? "", city: j.localidade ?? "", state: j.uf ?? "" };
  } catch {
    return null;
  }
}
