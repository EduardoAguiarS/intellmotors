/*
 * Pedir a confirmação da loja (ROADMAP A3). Funciona no navegador: qualquer componente chama askStore() e a janela
 * da loja (store-picker.tsx) abre no modo "Confirme a sua loja".
 */
export const STORE_PICKER_EVENT = "intell:store-picker";
/** "Só olhando": não abrir a janela da 1ª visita de novo nesta visita (sessionStorage). */
export const STORE_LATER_KEY = "im-store-later";

export function askStore() {
  window.dispatchEvent(new Event(STORE_PICKER_EVENT));
}
