import './TranslationView.css';

export type TranslationViewProps = {
  text: string;
};

export function TranslationView({ text }: TranslationViewProps) {
  return <p className="translation-view">{text}</p>;
}
