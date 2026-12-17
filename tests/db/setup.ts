import { beforeAll } from "vitest";
import { db } from "./helpers";

/*
 * Antes de cada arquivo de teste de banco: Pix e cartão online ligados (0080). Um banco novo nasce com eles
 * desligados, e boa parte dos testes faz pedidos com Pix. O teste de formas de pagamento desliga e religa.
 */
beforeAll(async () => {
  await db.from("store_settings").upsert({ id: 1, online_pix_enabled: true, online_card_enabled: true }).throwOnError();
});
