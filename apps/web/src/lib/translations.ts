// Traducciones de la web de eightbull.
// Claves planas con interpolación `{nombre}`. La política de premios y los datos
// del servidor (nombres de torneos, tiers) viajan sin traducir: esto solo cubre UI.

const es = {
  // Cabecera y navegación
  'nav.torneos': 'Torneos',
  'nav.comoFunciona': 'Cómo funciona',
  'nav.economia': 'Economía',
  'nav.suscripcion': 'Suscripción',
  'nav.jugar': 'Jugar',
  'nav.aria': 'Navegación principal',
  'brand.aria': 'eightbull, inicio',
  'wallet.conectar': 'Conectar wallet',
  'wallet.abrir': 'Abrir cuenta de wallet',
  'wallet.sinConfigurar': 'Wallet no configurada',
  'wallet.faltaConfig': 'Configura VITE_REOWN_PROJECT_ID en apps/web/.env.local',

  // Hero
  'hero.kicker': 'Billar y dardos · entry fees en USDC · Base',
  'hero.title1': 'El torneo empieza',
  'hero.title2': 'antes de la primera bola.',
  'hero.lead':
    'Inscripción con wallet, prize pool visible y pagos verificables. El juego ocurre en tu local; eightbull se encarga del bracket, del escrow y de que nadie discuta el bote.',
  'hero.verTorneos': 'Ver torneos',
  'hero.mesaPractica': 'Mesa de práctica',
  'hero.comoFunciona': 'Cómo funciona',
  'hero.configNote':
    'Modo lectura: falta {code} para habilitar la conexión de wallet. La API y los torneos siguen funcionando.',
  'hero.stat.abiertos': 'Torneos abiertos',
  'hero.stat.bote': 'Bote máximo',
  'hero.stat.red': 'Red',
  'hero.stat.reparto': 'Reparto',
  'hero.card.preview': 'Vista previa',
  'hero.card.mesa': 'Mesa 04 · 8-ball',
  'hero.card.ejemplo': 'Ejemplo de bote',
  'hero.card.premios': '80% premios',
  'hero.card.operaciones': '15% operaciones',
  'hero.card.fondo': '5% fondo',

  // Sección de torneos
  'torneos.eyebrow': 'Torneos',
  'torneos.heading': 'Elige mesa, paga la entrada y aparece en el bracket.',
  'torneos.metaUno': '1 torneo · actualizado cada 30 s',
  'torneos.meta': '{count} torneos · actualizado cada 30 s',
  'torneos.apiError':
    'No se pudo conectar con la API. Arranca el servicio con {codeServe} y revisa {codeUrl}. Detalle: {detail}',
  'torneos.vacio1': 'No hay torneos todavía.',
  'torneos.vacio2':
    'Aplica el seed demo o crea torneos desde una migración/operación administrativa.',

  // Tarjeta de torneo
  'tarjeta.inscripcionAbierta': 'Inscripción abierta',
  'tarjeta.bote': 'Bote máximo',
  'tarjeta.entryFee': 'Entry fee',
  'tarjeta.jugadores': 'Jugadores',
  'tarjeta.plazasAria': '{actual} de {max} plazas',
  'tarjeta.completo': 'Completo',
  'tarjeta.inscribirme': 'Inscribirme',
  'tarjeta.noDisponible': 'No disponible',

  // Cómo funciona
  'como.eyebrow': 'Cómo funciona',
  'como.heading': 'De la wallet a la mesa, sin fricción innecesaria.',
  'como.paso1.titulo': 'Elige torneo',
  'como.paso1.cuerpo':
    'La web muestra entry fee, plazas, fecha y el bote máximo calculado con la política económica publicada por la API.',
  'como.paso2.titulo': 'Paga con USDC',
  'como.paso2.cuerpo':
    'La API reserva un importe exacto por wallet y torneo. Tu wallet firma la transferencia a la tesorería; eightbull nunca ve tu seed.',
  'como.paso3.titulo': 'Confirma el indexer',
  'como.paso3.cuerpo':
    'El indexer espera las confirmaciones, inserta el tx_hash una sola vez y crea la inscripción. Sin doble gasto ni duplicados.',
  'como.notaMvp':
    'MVP: Base Sepolia por defecto y transferencia ERC-20 simple. Sin contrato propio, sin custodia y sin pagos automáticos de premios.',

  // Economía
  'economia.eyebrow': 'Economía transparente',
  'economia.heading': 'Todo el mundo ve el reparto antes de pagar.',
  'economia.intro':
    'El porcentaje vive en una sola política del backend. La web lo consume por API; no hay copias escondidas en el frontend ni en los handlers.',
  'economia.premios': 'Premios',
  'economia.premios.cuerpo':
    'Se reparte entre el podio. El prize pool solo se promete sobre inscripciones confirmadas, nunca sobre intenciones de pago.',
  'economia.podio': 'Podio:',
  'economia.operaciones': 'Operaciones',
  'economia.operaciones.cuerpo':
    'RPC, hosting, soporte, conciliación y adquisición de locales. Es el margen bruto del negocio, antes de costes fijos y legales.',
  'economia.fondo': 'Fondo comunitario',
  'economia.fondo.cuerpo':
    'Fondo separado para mesas, material y becas de entrada. Su uso debe quedar auditado y no se mezcla con la tesorería operativa.',
  'economia.nota':
    'No custodial. La wallet firma en el cliente. El backend verifica la transferencia y espera {confirmations} confirmaciones; los premios se pagan con multisig + hardware wallet, fuera del software.',

  // Suscripción
  'sub.eyebrow': 'Suscripción voluntaria',
  'sub.heading': 'Apoya el club. Sin apuestas, sin letra pequeña.',
  'sub.intro':
    'La suscripción es opcional y se paga en USDC sobre Base. Financia el fondo comunitario, el ranking y las mejoras de la mesa. No promete premios ni rentabilidad.',
  'sub.planActual': 'Tu plan actual:',
  'sub.activoHasta': 'Activo hasta {date}',
  'sub.cada': 'cada {days} días',
  'sub.renovar': 'Renovar',
  'sub.suscribirme': 'Suscribirme',

  // Diálogos de pago (compartidos)
  'pago.cerrar': 'Cerrar',
  'pago.suscripcion': 'Suscripción',
  'pago.tesoreríaNoConfigurada':
    'La tesorería no está configurada. El servicio funciona en modo lectura; define {code} para habilitar pagos.',
  'pago.conectaWallet': 'Conecta tu wallet para reservar el importe exacto de la inscripción.',
  'pago.conectaWalletSub': 'Conecta tu wallet para pagar la suscripción voluntaria en USDC.',
  'pago.faltaProjectId': 'Falta {code} en el entorno de la web.',
  'pago.reservando': 'Reservando importe exacto…',
  'pago.importeExacto': 'Importe exacto',
  'pago.plan': 'Plan',
  'pago.microUsdc': 'micro-USDC',
  'pago.tesorería': 'Tesorería',
  'pago.copiarDireccion': 'Copiar dirección',
  'pago.copiado': 'Copiado',
  'pago.reservaHasta': 'Reserva válida hasta',
  'pago.notaAntes': 'Envía',
  'pago.notaExacto': 'exactamente',
  'pago.notaDespues':
    'ese importe en USDC. El salt de micro-USDC permite que el indexer asocie el pago a este torneo y a esta wallet sin ambigüedad.',
  'pago.notaSubDespues':
    'el importe. La suscripción se activa cuando el indexer confirma la transferencia y la asocia a tu wallet.',
  'pago.cerrada':
    'La reserva fue cancelada o expiró y el pago no se concilió. Si ya enviaste USDC, conserva el txHash y contacta con el organizador para el reembolso.',
  'pago.cerradaSub':
    'La reserva caducó o se canceló. Cierra y vuelve a abrir para generar un importe nuevo.',
  'pago.expirada':
    'La reserva expiró. Cierra este diálogo y vuelve a abrirlo para generar un importe nuevo.',
  'pago.expiradaSub': 'La reserva expiró. Cierra este diálogo y vuelve a abrirlo.',
  'pago.firmando': 'Firmando…',
  'pago.pagarUsdc': 'Pagar {amount} con USDC',
  'pago.gasHint':
    'Necesitas una pequeña cantidad de ETH en Base para pagar el gas. Este MVP no incluye paymaster ni gas patrocinado.',
  'pago.gasHintSub': 'Necesitas una pequeña cantidad de ETH en Base para el gas.',
  'pago.oConTarjeta': 'o paga con tarjeta',
  'pago.abriendoStripe': 'Abriendo Stripe…',
  'pago.pagarTarjeta': 'Pagar con tarjeta · {amount}',
  'pago.tarjetaHint':
    'Serás redirigido a Stripe Checkout. eightbull no ve ni almacena los datos de tu tarjeta.',
  'pago.tarjetaHintSub':
    'Serás redirigido a Stripe Checkout. No compartes los datos de tu tarjeta con eightbull.',
  'pago.txEnviada': 'Transacción enviada:',
  'pago.verBasescan': 'Ver en Basescan',
  'pago.esperando':
    'Pago incluido en un bloque. Esperando {count} confirmaciones e indexación…',
  'pago.esperandoSub': 'Esperando confirmaciones e indexación…',
  'pago.txFallida': 'La transacción falló o fue reemplazada.',
  'pago.inscripcionOk':
    'Inscripción confirmada. El pago quedó conciliado con tu wallet y el bracket ya puede incluirte.',
  'pago.subOk': 'Suscripción confirmada.',
  'pago.subActivaHasta': 'Activa hasta {date}.',
  'pago.legal':
    'eightbull no custodia claves ni firma por ti. Si el pago no coincide exactamente con el importe reservado, no se crea la inscripción.',
  'pago.legalSub':
    'Suscripción voluntaria. No es una apuesta ni un contrato de rentabilidad. Puedes cancelarla no renovando; el acceso permanece hasta el final del periodo pagado.',
  'pago.errorGenerico': 'No se pudo completar la operación.',
  'pago.planDias': '{plan} · {days} días',

  // Mesa de práctica
  'mesa.jugador1': 'Jugador 1',
  'mesa.jugador2': 'Jugador 2',
  'mesa.eyebrow': 'Mesa de práctica',
  'mesa.titulo': '8-ball 3D',
  'mesa.credito': 'Motor MIT de Cliff Pyles · física port de pooltool ·',
  'mesa.creditos': 'créditos',
  'mesa.resultadoCopiado': 'Resultado copiado',
  'mesa.gano': 'Ganó {name}',
  'mesa.cerrar': 'Cerrar mesa',
  'mesa.cargando': 'Cargando mesa',
  'mesa.cargandoTexto':
    'PixiJS está montando la mesa y el motor de física. Puede tardar unos segundos.',
  'mesa.tituloIframe': 'Mesa de 8-ball',
  'mesa.resultadoNota':
    'Resultado de práctica. Para un torneo, el organizador lo registra en el panel admin.',
  'mesa.clipboard': 'Ganador: {name} ({jugador})',

  // Página de resultado de pago
  'result.confirmado': 'Pago confirmado',
  'result.noCompletado': 'Pago no completado',
  'result.enProceso': 'Pago en proceso',
  'result.tituloOk': 'Todo listo.',
  'result.tituloMal': 'Revisa el pago.',
  'result.tituloProceso': 'Confirmando con Stripe.',
  'result.leadOk':
    'Stripe confirmó el pago y eightbull ya lo concilió. Tu plaza o suscripción está activa.',
  'result.leadMal':
    'No se ha podido completar la operación. Si el banco te cobró, conserva el recibo y contacta con soporte antes de volver a pagar.',
  'result.leadProceso':
    'Stripe está procesando el pago. Esta página se actualiza sola; no cierres el navegador si puedes esperar unos segundos.',
  'result.importe': 'Importe',
  'result.tipo': 'Tipo',
  'result.tipoTorneo': 'Inscripción a torneo',
  'result.tipoSub': 'Suscripción',
  'result.estado': 'Estado',
  'result.sinReferencia': 'Falta la referencia del pago en la URL.',
  'result.volver': 'Volver a eightbull',
  'result.revisar': 'Revisar ahora',
  'result.nota':
    'Los datos de tarjeta se gestionan en Stripe. eightbull solo recibe el estado del pago y el importe; nunca almacena el número de tarjeta.',

  // Pie
  'footer.tagline': 'Torneos de billar y dardos con entry fees en USDC sobre Base.',
  'footer.usdc': 'USDC en {chain}',
  'footer.arriba': 'Volver arriba',
  'footer.legal':
    'Los torneos con entry fee pueden estar regulados según la jurisdicción. USDC no elimina obligaciones de KYC/AML, fiscalidad ni juego responsable. Si tu jurisdicción lo considera juego, aplica verificación de edad (+18), límites y mecanismos de autoexclusión. Este sitio no garantiza ingresos.',

  // Error de interfaz
  'error.eyebrow': 'Error de interfaz',
  'error.titulo': 'Algo falló al cargar la web.',
  'error.recargar': 'Recargar',

  // Selector de idioma
  'lang.etiqueta': 'Idioma',

  // Metadatos del documento
  'meta.title': 'eightbull — torneos con premios en USDC',
  'meta.description':
    'Torneos de billar y dardos con entry fees en USDC sobre Base. Prize pool visible, pagos verificables y reglas claras.',
}

export type Messages = typeof es
export type Locale = 'es' | 'en' | 'ca'

const en: Messages = {
  'nav.torneos': 'Tournaments',
  'nav.comoFunciona': 'How it works',
  'nav.economia': 'Economics',
  'nav.suscripcion': 'Subscription',
  'nav.jugar': 'Play',
  'nav.aria': 'Main navigation',
  'brand.aria': 'eightbull, home',
  'wallet.conectar': 'Connect wallet',
  'wallet.abrir': 'Open wallet account',
  'wallet.sinConfigurar': 'Wallet not configured',
  'wallet.faltaConfig': 'Set VITE_REOWN_PROJECT_ID in apps/web/.env.local',

  'hero.kicker': 'Billiards and darts · entry fees in USDC · Base',
  'hero.title1': 'The tournament starts',
  'hero.title2': 'before the first ball.',
  'hero.lead':
    'Wallet sign-up, visible prize pool and verifiable payouts. The game happens at your venue; eightbull handles the bracket, the escrow and making sure nobody argues over the pot.',
  'hero.verTorneos': 'See tournaments',
  'hero.mesaPractica': 'Practice table',
  'hero.comoFunciona': 'How it works',
  'hero.configNote':
    'Read-only mode: {code} is missing, so wallet connection is disabled. The API and the tournaments still work.',
  'hero.stat.abiertos': 'Open tournaments',
  'hero.stat.bote': 'Max pot',
  'hero.stat.red': 'Network',
  'hero.stat.reparto': 'Split',
  'hero.card.preview': 'Preview',
  'hero.card.mesa': 'Table 04 · 8-ball',
  'hero.card.ejemplo': 'Example pot',
  'hero.card.premios': '80% prizes',
  'hero.card.operaciones': '15% operations',
  'hero.card.fondo': '5% fund',

  'torneos.eyebrow': 'Tournaments',
  'torneos.heading': 'Pick a table, pay the entry and get on the bracket.',
  'torneos.metaUno': '1 tournament · refreshed every 30 s',
  'torneos.meta': '{count} tournaments · refreshed every 30 s',
  'torneos.apiError':
    'Could not reach the API. Start the service with {codeServe} and check {codeUrl}. Detail: {detail}',
  'torneos.vacio1': 'No tournaments yet.',
  'torneos.vacio2':
    'Apply the demo seed or create tournaments from a migration/admin operation.',

  'tarjeta.inscripcionAbierta': 'Open for sign-up',
  'tarjeta.bote': 'Max pot',
  'tarjeta.entryFee': 'Entry fee',
  'tarjeta.jugadores': 'Players',
  'tarjeta.plazasAria': '{actual} of {max} spots',
  'tarjeta.completo': 'Full',
  'tarjeta.inscribirme': 'Sign up',
  'tarjeta.noDisponible': 'Unavailable',

  'como.eyebrow': 'How it works',
  'como.heading': 'From the wallet to the table, with no needless friction.',
  'como.paso1.titulo': 'Pick a tournament',
  'como.paso1.cuerpo':
    'The site shows the entry fee, spots, date and the max pot computed from the economic policy published by the API.',
  'como.paso2.titulo': 'Pay with USDC',
  'como.paso2.cuerpo':
    'The API reserves an exact amount per wallet and tournament. Your wallet signs the transfer to the treasury; eightbull never sees your seed.',
  'como.paso3.titulo': 'The indexer confirms',
  'como.paso3.cuerpo':
    'The indexer waits for the confirmations, inserts the tx_hash exactly once and creates the entry. No double-spend, no duplicates.',
  'como.notaMvp':
    'MVP: Base Sepolia by default and a plain ERC-20 transfer. No custom contract, no custody and no automatic prize payouts.',

  'economia.eyebrow': 'Transparent economics',
  'economia.heading': 'Everyone sees the split before paying.',
  'economia.intro':
    'The percentage lives in a single backend policy. The web reads it from the API; there are no hidden copies in the frontend or the handlers.',
  'economia.premios': 'Prizes',
  'economia.premios.cuerpo':
    'Shared among the podium. The prize pool is only promised on confirmed entries, never on payment intentions.',
  'economia.podio': 'Podium:',
  'economia.operaciones': 'Operations',
  'economia.operaciones.cuerpo':
    'RPC, hosting, support, reconciliation and venue acquisition. This is the gross margin of the business, before fixed and legal costs.',
  'economia.fondo': 'Community fund',
  'economia.fondo.cuerpo':
    'A separate fund for tables, gear and entry scholarships. Its use must stay auditable and never mixes with the operating treasury.',
  'economia.nota':
    'Non-custodial. The wallet signs on the client. The backend verifies the transfer and waits {confirmations} confirmations; prizes are paid with multisig + hardware wallet, outside the software.',

  'sub.eyebrow': 'Voluntary subscription',
  'sub.heading': 'Support the club. No betting, no fine print.',
  'sub.intro':
    'The subscription is optional and paid in USDC on Base. It funds the community pool, the ranking and the table improvements. It promises neither prizes nor returns.',
  'sub.planActual': 'Your current plan:',
  'sub.activoHasta': 'Active until {date}',
  'sub.cada': 'every {days} days',
  'sub.renovar': 'Renew',
  'sub.suscribirme': 'Subscribe',

  'pago.cerrar': 'Close',
  'pago.suscripcion': 'Subscription',
  'pago.tesoreríaNoConfigurada':
    'The treasury is not configured. The service runs in read-only mode; set {code} to enable payments.',
  'pago.conectaWallet': 'Connect your wallet to reserve the exact sign-up amount.',
  'pago.conectaWalletSub': 'Connect your wallet to pay the voluntary USDC subscription.',
  'pago.faltaProjectId': '{code} is missing from the web environment.',
  'pago.reservando': 'Reserving the exact amount…',
  'pago.importeExacto': 'Exact amount',
  'pago.plan': 'Plan',
  'pago.microUsdc': 'micro-USDC',
  'pago.tesorería': 'Treasury',
  'pago.copiarDireccion': 'Copy address',
  'pago.copiado': 'Copied',
  'pago.reservaHasta': 'Reservation valid until',
  'pago.notaAntes': 'Send',
  'pago.notaExacto': 'exactly',
  'pago.notaDespues':
    'that amount in USDC. The micro-USDC salt lets the indexer tie the payment to this tournament and this wallet without ambiguity.',
  'pago.notaSubDespues':
    'the amount. The subscription activates when the indexer confirms the transfer and ties it to your wallet.',
  'pago.cerrada':
    'The reservation was cancelled or expired and the payment was not reconciled. If you already sent USDC, keep the txHash and contact the organiser for a refund.',
  'pago.cerradaSub':
    'The reservation expired or was cancelled. Close and reopen to get a new amount.',
  'pago.expirada':
    'The reservation expired. Close this dialog and reopen it to get a new amount.',
  'pago.expiradaSub': 'The reservation expired. Close this dialog and reopen it.',
  'pago.firmando': 'Signing…',
  'pago.pagarUsdc': 'Pay {amount} with USDC',
  'pago.gasHint':
    'You need a small amount of ETH on Base to pay for gas. This MVP includes no paymaster or sponsored gas.',
  'pago.gasHintSub': 'You need a small amount of ETH on Base for gas.',
  'pago.oConTarjeta': 'or pay by card',
  'pago.abriendoStripe': 'Opening Stripe…',
  'pago.pagarTarjeta': 'Pay by card · {amount}',
  'pago.tarjetaHint':
    'You will be redirected to Stripe Checkout. eightbull never sees or stores your card details.',
  'pago.tarjetaHintSub':
    'You will be redirected to Stripe Checkout. Your card details are not shared with eightbull.',
  'pago.txEnviada': 'Transaction sent:',
  'pago.verBasescan': 'View on Basescan',
  'pago.esperando': 'Payment included in a block. Waiting for {count} confirmations and indexing…',
  'pago.esperandoSub': 'Waiting for confirmations and indexing…',
  'pago.txFallida': 'The transaction failed or was replaced.',
  'pago.inscripcionOk':
    'Entry confirmed. The payment is reconciled with your wallet and the bracket can include you now.',
  'pago.subOk': 'Subscription confirmed.',
  'pago.subActivaHasta': 'Active until {date}.',
  'pago.legal':
    'eightbull holds no keys and never signs for you. If the payment does not match the reserved amount exactly, no entry is created.',
  'pago.legalSub':
    'Voluntary subscription. It is not a bet or a return contract. You can stop it by not renewing; access lasts until the end of the paid period.',
  'pago.errorGenerico': 'The operation could not be completed.',
  'pago.planDias': '{plan} · {days} days',

  'mesa.jugador1': 'Player 1',
  'mesa.jugador2': 'Player 2',
  'mesa.eyebrow': 'Practice table',
  'mesa.titulo': '8-ball 3D',
  'mesa.credito': 'MIT engine by Cliff Pyles · physics port of pooltool ·',
  'mesa.creditos': 'credits',
  'mesa.resultadoCopiado': 'Result copied',
  'mesa.gano': '{name} won',
  'mesa.cerrar': 'Close table',
  'mesa.cargando': 'Loading the table',
  'mesa.cargandoTexto':
    'PixiJS is setting up the table and the physics engine. It may take a few seconds.',
  'mesa.tituloIframe': '8-ball table',
  'mesa.resultadoNota':
    'Practice result. For a tournament, the organiser records it in the admin panel.',
  'mesa.clipboard': 'Winner: {name} ({jugador})',

  'result.confirmado': 'Payment confirmed',
  'result.noCompletado': 'Payment not completed',
  'result.enProceso': 'Payment in progress',
  'result.tituloOk': 'All set.',
  'result.tituloMal': 'Check the payment.',
  'result.tituloProceso': 'Confirming with Stripe.',
  'result.leadOk':
    'Stripe confirmed the payment and eightbull already reconciled it. Your spot or subscription is active.',
  'result.leadMal':
    'The operation could not be completed. If your bank charged you, keep the receipt and contact support before paying again.',
  'result.leadProceso':
    'Stripe is processing the payment. This page refreshes itself; keep the browser open if you can wait a few seconds.',
  'result.importe': 'Amount',
  'result.tipo': 'Type',
  'result.tipoTorneo': 'Tournament entry',
  'result.tipoSub': 'Subscription',
  'result.estado': 'Status',
  'result.sinReferencia': 'The payment reference is missing from the URL.',
  'result.volver': 'Back to eightbull',
  'result.revisar': 'Check now',
  'result.nota':
    'Card details are handled by Stripe. eightbull only receives the payment status and amount; it never stores the card number.',

  'footer.tagline': 'Billiards and darts tournaments with entry fees in USDC on Base.',
  'footer.usdc': 'USDC on {chain}',
  'footer.arriba': 'Back to top',
  'footer.legal':
    'Entry-fee tournaments may be regulated depending on the jurisdiction. USDC does not remove KYC/AML, tax or responsible-play obligations. If your jurisdiction treats this as gambling, apply age verification (+18), limits and self-exclusion mechanisms. This site guarantees no income.',

  'error.eyebrow': 'UI error',
  'error.titulo': 'Something went wrong loading the site.',
  'error.recargar': 'Reload',

  // Language switcher
  'lang.etiqueta': 'Language',

  // Document metadata
  'meta.title': 'eightbull — tournaments with USDC prizes',
  'meta.description':
    'Billiards and darts tournaments with entry fees in USDC on Base. Visible prize pool, verifiable payouts and clear rules.',
}

const ca: Messages = {
  'nav.torneos': 'Torneigs',
  'nav.comoFunciona': 'Com funciona',
  'nav.economia': 'Economia',
  'nav.suscripcion': 'Subscripció',
  'nav.jugar': 'Jugar',
  'nav.aria': 'Navegació principal',
  'brand.aria': 'eightbull, inici',
  'wallet.conectar': 'Connecta la wallet',
  'wallet.abrir': 'Obre el compte de la wallet',
  'wallet.sinConfigurar': 'Wallet no configurada',
  'wallet.faltaConfig': 'Configura VITE_REOWN_PROJECT_ID a apps/web/.env.local',

  'hero.kicker': 'Billar i dards · entry fees en USDC · Base',
  'hero.title1': 'El torneig comença',
  'hero.title2': 'abans de la primera bola.',
  'hero.lead':
    'Inscripció amb wallet, prize pool visible i pagaments verificables. El joc passa al teu local; eightbull s’encarrega del bracket, de l’escrow i que ningú discuteixi el pot.',
  'hero.verTorneos': 'Veure torneigs',
  'hero.mesaPractica': 'Taula de pràctica',
  'hero.comoFunciona': 'Com funciona',
  'hero.configNote':
    'Mode lectura: falta {code} per habilitar la connexió de wallet. L’API i els torneigs segueixen funcionant.',
  'hero.stat.abiertos': 'Torneigs oberts',
  'hero.stat.bote': 'Pot màxim',
  'hero.stat.red': 'Xarxa',
  'hero.stat.reparto': 'Repartiment',
  'hero.card.preview': 'Vista prèvia',
  'hero.card.mesa': 'Taula 04 · 8-ball',
  'hero.card.ejemplo': 'Exemple de pot',
  'hero.card.premios': '80% premis',
  'hero.card.operaciones': '15% operacions',
  'hero.card.fondo': '5% fons',

  'torneos.eyebrow': 'Torneigs',
  'torneos.heading': 'Tria taula, paga l’entrada i apareix al bracket.',
  'torneos.metaUno': '1 torneig · actualitzat cada 30 s',
  'torneos.meta': '{count} torneigs · actualitzat cada 30 s',
  'torneos.apiError':
    'No s’ha pogut connectar amb l’API. Arrenca el servei amb {codeServe} i revisa {codeUrl}. Detall: {detail}',
  'torneos.vacio1': 'Encara no hi ha torneigs.',
  'torneos.vacio2': 'Aplica el seed demo o crea torneigs des d’una migració/operació administrativa.',

  'tarjeta.inscripcionAbierta': 'Inscripció oberta',
  'tarjeta.bote': 'Pot màxim',
  'tarjeta.entryFee': 'Entry fee',
  'tarjeta.jugadores': 'Jugadors',
  'tarjeta.plazasAria': '{actual} de {max} places',
  'tarjeta.completo': 'Complet',
  'tarjeta.inscribirme': 'Inscriure-m’hi',
  'tarjeta.noDisponible': 'No disponible',

  'como.eyebrow': 'Com funciona',
  'como.heading': 'De la wallet a la taula, sense fricció innecessària.',
  'como.paso1.titulo': 'Tria torneig',
  'como.paso1.cuerpo':
    'La web mostra l’entry fee, les places, la data i el pot màxim calculat amb la política econòmica publicada per l’API.',
  'como.paso2.titulo': 'Paga amb USDC',
  'como.paso2.cuerpo':
    'L’API reserva un import exacte per wallet i torneig. La teva wallet signa la transferència a la tresoreria; eightbull no veu mai la teva seed.',
  'como.paso3.titulo': 'L’indexer confirma',
  'como.paso3.cuerpo':
    'L’indexer espera les confirmacions, insereix el tx_hash una sola vegada i crea la inscripció. Sense doble despesa ni duplicats.',
  'como.notaMvp':
    'MVP: Base Sepolia per defecte i transferència ERC-20 simple. Sense contracte propi, sense custòdia i sense pagaments automàtics de premis.',

  'economia.eyebrow': 'Economia transparent',
  'economia.heading': 'Tothom veu el repartiment abans de pagar.',
  'economia.intro':
    'El percentatge viu en una sola política del backend. La web el consumeix per API; no hi ha còpies amagades al frontend ni als handlers.',
  'economia.premios': 'Premis',
  'economia.premios.cuerpo':
    'Es reparteix entre el podi. El prize pool només es promet sobre inscripcions confirmades, mai sobre intencions de pagament.',
  'economia.podio': 'Podi:',
  'economia.operaciones': 'Operacions',
  'economia.operaciones.cuerpo':
    'RPC, hosting, suport, conciliació i adquisició de locals. És el marge brut del negoci, abans de costos fixos i legals.',
  'economia.fondo': 'Fons comunitari',
  'economia.fondo.cuerpo':
    'Fons separat per a taules, material i beques d’entrada. El seu ús ha de quedar auditat i no es barreja amb la tresoreria operativa.',
  'economia.nota':
    'Sense custòdia. La wallet signa al client. El backend verifica la transferència i espera {confirmations} confirmacions; els premis es paguen amb multisig + hardware wallet, fora del programari.',

  'sub.eyebrow': 'Subscripció voluntària',
  'sub.heading': 'Dona suport al club. Sense apostes, sense lletra petita.',
  'sub.intro':
    'La subscripció és opcional i es paga en USDC sobre Base. Finança el fons comunitari, el rànquing i les millores de la taula. No promet premis ni rendibilitat.',
  'sub.planActual': 'El teu pla actual:',
  'sub.activoHasta': 'Actiu fins al {date}',
  'sub.cada': 'cada {days} dies',
  'sub.renovar': 'Renovar',
  'sub.suscribirme': 'Subscriure-m’hi',

  'pago.cerrar': 'Tanca',
  'pago.suscripcion': 'Subscripció',
  'pago.tesoreríaNoConfigurada':
    'La tresoreria no està configurada. El servei funciona en mode lectura; defineix {code} per habilitar els pagaments.',
  'pago.conectaWallet': 'Connecta la wallet per reservar l’import exacte de la inscripció.',
  'pago.conectaWalletSub': 'Connecta la wallet per pagar la subscripció voluntària en USDC.',
  'pago.faltaProjectId': 'Falta {code} a l’entorn de la web.',
  'pago.reservando': 'Reservant l’import exacte…',
  'pago.importeExacto': 'Import exacte',
  'pago.plan': 'Pla',
  'pago.microUsdc': 'micro-USDC',
  'pago.tesorería': 'Tresoreria',
  'pago.copiarDireccion': 'Copia l’adreça',
  'pago.copiado': 'Copiat',
  'pago.reservaHasta': 'Reserva vàlida fins',
  'pago.notaAntes': 'Envia',
  'pago.notaExacto': 'exactament',
  'pago.notaDespues':
    'aquest import en USDC. El salt de micro-USDC permet que l’indexer associï el pagament a aquest torneig i a aquesta wallet sense ambigüitat.',
  'pago.notaSubDespues':
    'l’import. La subscripció s’activa quan l’indexer confirma la transferència i l’associa a la teva wallet.',
  'pago.cerrada':
    'La reserva es va cancel·lar o va caducar i el pagament no es va conciliar. Si ja vas enviar USDC, conserva el txHash i contacta amb l’organització per al reemborsament.',
  'pago.cerradaSub':
    'La reserva va caducar o es va cancel·lar. Tanca i torna a obrir per generar un import nou.',
  'pago.expirada':
    'La reserva ha caducat. Tanca aquest diàleg i torna a obrir-lo per generar un import nou.',
  'pago.expiradaSub': 'La reserva ha caducat. Tanca aquest diàleg i torna a obrir-lo.',
  'pago.firmando': 'Signant…',
  'pago.pagarUsdc': 'Paga {amount} amb USDC',
  'pago.gasHint':
    'Necessites una petita quantitat d’ETH a Base per pagar el gas. Aquest MVP no inclou paymaster ni gas patrocinat.',
  'pago.gasHintSub': 'Necessites una petita quantitat d’ETH a Base per al gas.',
  'pago.oConTarjeta': 'o paga amb targeta',
  'pago.abriendoStripe': 'Obrint Stripe…',
  'pago.pagarTarjeta': 'Paga amb targeta · {amount}',
  'pago.tarjetaHint':
    'Seràs redirigit a Stripe Checkout. eightbull no veu ni emmagatzema les dades de la teva targeta.',
  'pago.tarjetaHintSub':
    'Seràs redirigit a Stripe Checkout. No comparteixes les dades de la targeta amb eightbull.',
  'pago.txEnviada': 'Transacció enviada:',
  'pago.verBasescan': 'Veure a Basescan',
  'pago.esperando': 'Pagament inclòs en un bloc. Esperant {count} confirmacions i indexació…',
  'pago.esperandoSub': 'Esperant confirmacions i indexació…',
  'pago.txFallida': 'La transacció ha fallat o ha estat substituïda.',
  'pago.inscripcionOk':
    'Inscripció confirmada. El pagament ha quedat conciliat amb la teva wallet i el bracket ja et pot incloure.',
  'pago.subOk': 'Subscripció confirmada.',
  'pago.subActivaHasta': 'Activa fins al {date}.',
  'pago.legal':
    'eightbull no custodia claus ni signa per tu. Si el pagament no coincideix exactament amb l’import reservat, no es crea la inscripció.',
  'pago.legalSub':
    'Subscripció voluntària. No és una aposta ni un contracte de rendibilitat. Pots cancel·lar-la no renovant; l’accés es manté fins al final del període pagat.',
  'pago.errorGenerico': 'No s’ha pogut completar l’operació.',
  'pago.planDias': '{plan} · {days} dies',

  'mesa.jugador1': 'Jugador 1',
  'mesa.jugador2': 'Jugador 2',
  'mesa.eyebrow': 'Taula de pràctica',
  'mesa.titulo': '8-ball 3D',
  'mesa.credito': 'Motor MIT de Cliff Pyles · física port de pooltool ·',
  'mesa.creditos': 'crèdits',
  'mesa.resultadoCopiado': 'Resultat copiat',
  'mesa.gano': 'Ha guanyat {name}',
  'mesa.cerrar': 'Tanca la taula',
  'mesa.cargando': 'Carregant la taula',
  'mesa.cargandoTexto':
    'PixiJS està muntant la taula i el motor de física. Pot trigar uns segons.',
  'mesa.tituloIframe': 'Taula de 8-ball',
  'mesa.resultadoNota':
    'Resultat de pràctica. Per a un torneig, l’organització el registra al panell admin.',
  'mesa.clipboard': 'Guanyador: {name} ({jugador})',

  'result.confirmado': 'Pagament confirmat',
  'result.noCompletado': 'Pagament no completat',
  'result.enProceso': 'Pagament en procés',
  'result.tituloOk': 'Tot a punt.',
  'result.tituloMal': 'Revisa el pagament.',
  'result.tituloProceso': 'Confirmant amb Stripe.',
  'result.leadOk':
    'Stripe ha confirmat el pagament i eightbull ja l’ha conciliat. La teva plaça o subscripció està activa.',
  'result.leadMal':
    'No s’ha pogut completar l’operació. Si el banc t’ha cobrat, conserva el rebut i contacta amb suport abans de tornar a pagar.',
  'result.leadProceso':
    'Stripe està processant el pagament. Aquesta pàgina s’actualitza sola; no tanquis el navegador si pots esperar uns segons.',
  'result.importe': 'Import',
  'result.tipo': 'Tipus',
  'result.tipoTorneo': 'Inscripció a torneig',
  'result.tipoSub': 'Subscripció',
  'result.estado': 'Estat',
  'result.sinReferencia': 'Falta la referència del pagament a la URL.',
  'result.volver': 'Torna a eightbull',
  'result.revisar': 'Revisa ara',
  'result.nota':
    'Les dades de targeta es gestionen a Stripe. eightbull només rep l’estat del pagament i l’import; mai no emmagatzema el número de targeta.',

  'footer.tagline': 'Torneigs de billar i dards amb entry fees en USDC sobre Base.',
  'footer.usdc': 'USDC a {chain}',
  'footer.arriba': 'Torna amunt',
  'footer.legal':
    'Els torneigs amb entry fee poden estar regulats segons la jurisdicció. USDC no elimina les obligacions de KYC/AML, fiscalitat ni joc responsable. Si la teva jurisdicció ho considera joc, aplica verificació d’edat (+18), límits i mecanismes d’autoexclusió. Aquest lloc no garanteix ingressos.',

  'error.eyebrow': 'Error d’interfície',
  'error.titulo': 'Alguna cosa ha fallat en carregar la web.',
  'error.recargar': 'Recarrega',

  'lang.etiqueta': 'Idioma',

  // Metadades del document
  'meta.title': 'eightbull — torneigs amb premis en USDC',
  'meta.description':
    'Torneigs de billar i dards amb entry fees en USDC sobre Base. Prize pool visible, pagaments verificables i regles clares.',
}

export const translations: Record<Locale, Messages> = { es, en, ca }
export const locales: Locale[] = ['es', 'en', 'ca']
