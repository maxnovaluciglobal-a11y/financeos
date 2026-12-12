// Copy de los correos de activación y de regreso (12-dic-2026) en los 4 idiomas
// de la app. Consejos concretos para empezar, sin precios ni ofertas. Voz de
// producto: sin exclamaciones ni emoji, sin voseo, alemán de "Sie".
import type { EmailLang } from "../_shared/emailLang.ts";

export type LifecycleStep = "activation_1" | "activation_3" | "activation_7" | "comeback_14";
export const LIFECYCLE_STEPS: LifecycleStep[] = ["activation_1", "activation_3", "activation_7", "comeback_14"];

export interface StepCopy { subject: string; preheader: string; paragraphs: string[]; cta: string }
export interface LifecycleCopy { steps: Record<LifecycleStep, StepCopy>; why: string; unsubscribe: string }

export const LIFECYCLE_TEMPLATES: Record<EmailLang, LifecycleCopy> = {
  es: {
    steps: {
      activation_1: {
        subject: "Tu primer movimiento en moyiq toma un minuto",
        preheader: "Con un solo registro ya ves cuánto te queda este mes.",
        paragraphs: [
          "Creaste tu cuenta en moyiq. Para que la app te muestre algo útil, anota tu sueldo o tu último gasto: con un solo registro ya ves cuánto te queda este mes.",
          "Usa el botón + de la parte de abajo. Monto, categoría y listo.",
        ],
        cta: "Anotar mi primer movimiento",
      },
      activation_3: {
        subject: "Importa tu banco en vez de escribir",
        preheader: "CSV o Excel de tu banco. Se procesa en tu dispositivo.",
        paragraphs: [
          "Si escribir cada gasto no es lo tuyo, descarga el extracto de tu banco en CSV o Excel e impórtalo en moyiq. La app reconoce el formato de varios bancos y asigna las categorías.",
          "El archivo se procesa en tu dispositivo: tus movimientos no se suben a ningún servidor.",
        ],
        cta: "Importar mi extracto",
      },
      activation_7: {
        subject: "¿Qué te frenó con moyiq?",
        preheader: "Responde este correo: lo lee una persona del equipo.",
        paragraphs: [
          "Hace una semana creaste tu cuenta y todavía no anotaste ningún movimiento. Queremos entender por qué.",
          "Si algo no se entendió, faltaba tu banco o tu moneda, o simplemente no era el momento, responde este correo con una línea. Lo lee una persona del equipo y nos ayuda a mejorar la app.",
        ],
        cta: "Abrir moyiq",
      },
      comeback_14: {
        subject: "Pon al día tus números en moyiq",
        preheader: "Dos semanas sin abrir la app. Cinco minutos alcanzan.",
        paragraphs: [
          "Hace dos semanas que no abres moyiq. Si anotas lo de estos días, o importas el extracto de tu banco, tu presupuesto y lo que te queda del mes vuelven a estar al día.",
          "Tus datos siguen donde los dejaste.",
        ],
        cta: "Ponerme al día",
      },
    },
    why: "Recibes este correo porque creaste una cuenta en moyiq. Son consejos para usar la app.",
    unsubscribe: "Dejar de recibir estos consejos",
  },
  en: {
    steps: {
      activation_1: {
        subject: "Your first entry in moyiq takes a minute",
        preheader: "With a single entry you already see what is left this month.",
        paragraphs: [
          "You created your moyiq account. For the app to show you something useful, add your salary or your last expense: with a single entry you already see what is left this month.",
          "Use the + button at the bottom. Amount, category, done.",
        ],
        cta: "Add my first entry",
      },
      activation_3: {
        subject: "Import your bank instead of typing",
        preheader: "CSV or Excel from your bank. Processed on your device.",
        paragraphs: [
          "If typing each expense is not for you, download your bank statement as CSV or Excel and import it into moyiq. The app recognizes the format of several banks and assigns the categories.",
          "The file is processed on your device: your transactions are not uploaded to any server.",
        ],
        cta: "Import my statement",
      },
      activation_7: {
        subject: "What held you back with moyiq?",
        preheader: "Reply to this email: a person on our team reads it.",
        paragraphs: [
          "You created your account a week ago and have not added any entries yet. We want to understand why.",
          "If something was unclear, your bank or currency was missing, or it simply was not the right time, reply to this email with one line. A person on our team reads it, and it helps us improve the app.",
        ],
        cta: "Open moyiq",
      },
      comeback_14: {
        subject: "Bring your numbers up to date in moyiq",
        preheader: "Two weeks without opening the app. Five minutes is enough.",
        paragraphs: [
          "You have not opened moyiq in two weeks. If you add what happened these days, or import your bank statement, your budget and what is left this month are up to date again.",
          "Your data is where you left it.",
        ],
        cta: "Catch up",
      },
    },
    why: "You receive this email because you created a moyiq account. These are tips for using the app.",
    unsubscribe: "Stop these tips",
  },
  pt: {
    steps: {
      activation_1: {
        subject: "Seu primeiro registro no moyiq leva um minuto",
        preheader: "Com um só registro você já vê quanto sobra neste mês.",
        paragraphs: [
          "Você criou sua conta no moyiq. Para o app mostrar algo útil, registre seu salário ou seu último gasto: com um só registro você já vê quanto sobra neste mês.",
          "Use o botão + na parte de baixo. Valor, categoria e pronto.",
        ],
        cta: "Registrar meu primeiro movimento",
      },
      activation_3: {
        subject: "Importe seu banco em vez de digitar",
        preheader: "CSV ou Excel do seu banco. Processado no seu dispositivo.",
        paragraphs: [
          "Se digitar cada gasto não é para você, baixe o extrato do seu banco em CSV ou Excel e importe no moyiq. O app reconhece o formato de vários bancos e atribui as categorias.",
          "O arquivo é processado no seu dispositivo: seus movimentos não são enviados a nenhum servidor.",
        ],
        cta: "Importar meu extrato",
      },
      activation_7: {
        subject: "O que te travou no moyiq?",
        preheader: "Responda este e-mail: uma pessoa da equipe lê.",
        paragraphs: [
          "Você criou sua conta há uma semana e ainda não registrou nenhum movimento. Queremos entender por quê.",
          "Se algo não ficou claro, faltava seu banco ou sua moeda, ou simplesmente não era o momento, responda este e-mail com uma linha. Uma pessoa da equipe lê e isso nos ajuda a melhorar o app.",
        ],
        cta: "Abrir o moyiq",
      },
      comeback_14: {
        subject: "Atualize seus números no moyiq",
        preheader: "Duas semanas sem abrir o app. Cinco minutos bastam.",
        paragraphs: [
          "Faz duas semanas que você não abre o moyiq. Se registrar o que aconteceu nesses dias, ou importar o extrato do seu banco, seu orçamento e o que sobra do mês voltam a estar em dia.",
          "Seus dados continuam onde você deixou.",
        ],
        cta: "Colocar em dia",
      },
    },
    why: "Você recebe este e-mail porque criou uma conta no moyiq. São dicas para usar o app.",
    unsubscribe: "Deixar de receber estas dicas",
  },
  de: {
    steps: {
      activation_1: {
        subject: "Ihr erster Eintrag in moyiq dauert eine Minute",
        preheader: "Mit einem einzigen Eintrag sehen Sie, was diesen Monat übrig bleibt.",
        paragraphs: [
          "Sie haben Ihr moyiq-Konto erstellt. Damit die App Ihnen etwas Nützliches zeigt, erfassen Sie Ihr Gehalt oder Ihre letzte Ausgabe: Mit einem einzigen Eintrag sehen Sie, was diesen Monat übrig bleibt.",
          "Nutzen Sie die Schaltfläche + unten. Betrag, Kategorie, fertig.",
        ],
        cta: "Ersten Eintrag erfassen",
      },
      activation_3: {
        subject: "Importieren Sie Ihre Bank, statt zu tippen",
        preheader: "CSV oder Excel Ihrer Bank. Verarbeitet auf Ihrem Gerät.",
        paragraphs: [
          "Wenn Sie nicht jede Ausgabe eintippen möchten, laden Sie Ihren Kontoauszug als CSV oder Excel herunter und importieren Sie ihn in moyiq. Die App erkennt das Format mehrerer Banken und ordnet die Kategorien zu.",
          "Die Datei wird auf Ihrem Gerät verarbeitet: Ihre Umsätze werden auf keinen Server hochgeladen.",
        ],
        cta: "Kontoauszug importieren",
      },
      activation_7: {
        subject: "Was hat Sie bei moyiq gebremst?",
        preheader: "Antworten Sie auf diese E-Mail: Eine Person aus unserem Team liest sie.",
        paragraphs: [
          "Sie haben Ihr Konto vor einer Woche erstellt und noch keinen Eintrag erfasst. Wir möchten verstehen, warum.",
          "Wenn etwas unklar war, Ihre Bank oder Währung fehlte oder es einfach nicht der richtige Moment war, antworten Sie mit einer Zeile auf diese E-Mail. Eine Person aus unserem Team liest sie, und das hilft uns, die App zu verbessern.",
        ],
        cta: "moyiq öffnen",
      },
      comeback_14: {
        subject: "Bringen Sie Ihre Zahlen in moyiq auf den neuesten Stand",
        preheader: "Zwei Wochen ohne die App. Fünf Minuten reichen.",
        paragraphs: [
          "Sie haben moyiq seit zwei Wochen nicht geöffnet. Wenn Sie die letzten Tage erfassen oder Ihren Kontoauszug importieren, sind Ihr Budget und der Rest des Monats wieder aktuell.",
          "Ihre Daten sind dort, wo Sie sie gelassen haben.",
        ],
        cta: "Jetzt aktualisieren",
      },
    },
    why: "Sie erhalten diese E-Mail, weil Sie ein moyiq-Konto erstellt haben. Es sind Tipps zur Nutzung der App.",
    unsubscribe: "Diese Tipps abbestellen",
  },
};
