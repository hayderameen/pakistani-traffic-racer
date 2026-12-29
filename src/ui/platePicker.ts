import { plates, type PlateStyle, type PlateStyleId } from '../config';
import { cleanPlateText, type PlateChoice } from '../render/plate';

const IDS = Object.keys(plates.styles) as PlateStyleId[];

function saved(): PlateChoice {
  try {
    const p = JSON.parse(localStorage.getItem('plate') ?? '');
    if (IDS.includes(p.style) && typeof p.text === 'string') return { style: p.style, text: cleanPlateText(p.text) };
  } catch { /* nothing saved yet */ }
  return { style: IDS[0], text: '' };
}

/** The number plate button on the menu, and the window it opens. */
export class PlatePicker {
  private choice = saved();

  constructor(root: HTMLElement, private dialog: HTMLDialogElement, plate: HTMLCanvasElement, private onChange: (c: PlateChoice) => void) {
    const copy = () => { const c = document.createElement('canvas'); c.width = 256; c.height = Math.round((256 * plate.height) / plate.width); return c; };
    const [small, large] = [copy(), plate];
    const open = document.createElement('button');
    open.className = 'plate-open';
    open.append(small, 'Number plate');
    open.onclick = () => dialog.showModal();
    root.append(open);

    const text = document.createElement('input');
    text.maxLength = 40; // trimmed to plates.maxLetters below, after unusable signs are removed
    text.autocomplete = 'off';
    text.spellcheck = false;
    text.enterKeyHint = 'done';
    const label = document.createElement('label');
    label.append(`Your text (up to ${plates.maxLetters} letters or numbers)`, text);
    const styles = document.createElement('div');
    styles.className = 'plate-styles';
    const buttons = IDS.map((id) => {
      const s: PlateStyle = plates.styles[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.name;
      b.style.cssText = `background:${s.board};color:${s.ink};border-bottom-color:${s.band ?? s.ink}`;
      b.onclick = () => { this.choice.style = id; show(); };
      styles.append(b);
      return b;
    });
    const show = () => {
      buttons.forEach((b, i) => { b.ariaPressed = String(IDS[i] === this.choice.style); });
      text.placeholder = plates.styles[this.choice.style].example;
      this.onChange(this.choice);
      small.getContext('2d')!.drawImage(plate, 0, 0, small.width, small.height);
      localStorage.setItem('plate', JSON.stringify(this.choice));
    };
    const read = () => { this.choice.text = cleanPlateText(text.value); show(); };
    text.oninput = (e) => {
      if ((e as InputEvent).isComposing) return; // half-typed Urdu or phone suggestions
      read();
      if (text.value !== this.choice.text) text.value = this.choice.text;
    };
    text.addEventListener('compositionend', () => { read(); text.value = this.choice.text; });
    text.value = this.choice.text;

    const h = document.createElement('h2');
    h.textContent = 'Number plate';
    const form = document.createElement('form');
    form.method = 'dialog';
    const done = document.createElement('button');
    done.textContent = 'Done';
    done.className = 'done';
    form.append(h, large, label, styles, done);
    dialog.append(form);
    dialog.addEventListener('keydown', (e) => e.stopPropagation()); // typing must not steer or restart
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    show();
  }
}
