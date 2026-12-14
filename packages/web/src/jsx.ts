import type { Renderable } from '@brishstack/js';

declare module '@brishstack/js' {
  interface RenderNodes {
    dom: Node;
  }
}

/**
 * What compiled JSX accepts, matching the helpers of `@brishstack/web`. Attributes take plain
 * values (`value={draft()}`, which the compiler keeps live), not accessors, under their HTML, SVG
 * or MathML names. `null`, `undefined` and `false` remove an attribute and `true` sets it empty.
 * A custom element is declared by augmenting `IntrinsicElements`.
 */
declare module '@brishstack/js/jsx-runtime' {
  export namespace JSX {
    /** An attribute that takes text. */
    type Str = string | false | null | undefined;
    /** An attribute that takes a number or text. */
    type Num = number | Str;
    /** A boolean attribute: present or absent. */
    type Bool = boolean | '' | null | undefined;
    /** An enumerated attribute, spelled out because `false` would remove it. */
    type Enum<V extends string> = V | '' | null | undefined;

    /** Text attributes that may also be written bare (`download`), which sets them empty. */
    type BareName = 'download' | 'crossorigin';

    type Strs<K extends string> = { [P in K]?: P extends BareName ? Str | true : Str };
    type Nums<K extends string> = { [P in K]?: Num };
    type Bools<K extends string> = { [P in K]?: Bool };

    /** The handler of `onClick` and the like: a function, or an object with `handleEvent`. */
    type EventHandler<E, T> =
      | ((e: E & { currentTarget: T }) => unknown)
      | { handleEvent(e: E & { currentTarget: T }): unknown; passive?: boolean; capture?: boolean; once?: boolean }
      | false
      | null
      | undefined;

    /** The events that have an `onName` prop, by that name. Any other event is `on:name`. */
    interface EventNames {
      Abort: 'abort';
      AnimationCancel: 'animationcancel';
      AnimationEnd: 'animationend';
      AnimationIteration: 'animationiteration';
      AnimationStart: 'animationstart';
      AuxClick: 'auxclick';
      BeforeInput: 'beforeinput';
      BeforeToggle: 'beforetoggle';
      Blur: 'blur';
      Cancel: 'cancel';
      CanPlay: 'canplay';
      CanPlayThrough: 'canplaythrough';
      Change: 'change';
      Click: 'click';
      Close: 'close';
      CompositionEnd: 'compositionend';
      CompositionStart: 'compositionstart';
      CompositionUpdate: 'compositionupdate';
      ContextMenu: 'contextmenu';
      Copy: 'copy';
      CueChange: 'cuechange';
      Cut: 'cut';
      DblClick: 'dblclick';
      Drag: 'drag';
      DragEnd: 'dragend';
      DragEnter: 'dragenter';
      DragLeave: 'dragleave';
      DragOver: 'dragover';
      DragStart: 'dragstart';
      Drop: 'drop';
      DurationChange: 'durationchange';
      Emptied: 'emptied';
      Ended: 'ended';
      Error: 'error';
      Focus: 'focus';
      FocusIn: 'focusin';
      FocusOut: 'focusout';
      FormData: 'formdata';
      FullscreenChange: 'fullscreenchange';
      FullscreenError: 'fullscreenerror';
      GotPointerCapture: 'gotpointercapture';
      Input: 'input';
      Invalid: 'invalid';
      KeyDown: 'keydown';
      KeyUp: 'keyup';
      Load: 'load';
      LoadedData: 'loadeddata';
      LoadedMetadata: 'loadedmetadata';
      LoadStart: 'loadstart';
      LostPointerCapture: 'lostpointercapture';
      MouseDown: 'mousedown';
      MouseEnter: 'mouseenter';
      MouseLeave: 'mouseleave';
      MouseMove: 'mousemove';
      MouseOut: 'mouseout';
      MouseOver: 'mouseover';
      MouseUp: 'mouseup';
      Paste: 'paste';
      Pause: 'pause';
      Play: 'play';
      Playing: 'playing';
      PointerCancel: 'pointercancel';
      PointerDown: 'pointerdown';
      PointerEnter: 'pointerenter';
      PointerLeave: 'pointerleave';
      PointerMove: 'pointermove';
      PointerOut: 'pointerout';
      PointerOver: 'pointerover';
      PointerUp: 'pointerup';
      Progress: 'progress';
      RateChange: 'ratechange';
      Reset: 'reset';
      Resize: 'resize';
      Scroll: 'scroll';
      ScrollEnd: 'scrollend';
      Seeked: 'seeked';
      Seeking: 'seeking';
      Select: 'select';
      SelectionChange: 'selectionchange';
      SelectStart: 'selectstart';
      SlotChange: 'slotchange';
      Stalled: 'stalled';
      Submit: 'submit';
      Suspend: 'suspend';
      TimeUpdate: 'timeupdate';
      Toggle: 'toggle';
      TouchCancel: 'touchcancel';
      TouchEnd: 'touchend';
      TouchMove: 'touchmove';
      TouchStart: 'touchstart';
      TransitionCancel: 'transitioncancel';
      TransitionEnd: 'transitionend';
      TransitionRun: 'transitionrun';
      TransitionStart: 'transitionstart';
      VolumeChange: 'volumechange';
      Waiting: 'waiting';
      Wheel: 'wheel';
    }

    /** The event object of `name`; a plain `Event` for one this version of the DOM types lacks. */
    type EventOf<name> = name extends keyof HTMLElementEventMap ? HTMLElementEventMap[name] : Event;

    type EventProps<T> = { [K in keyof EventNames as `on${K}`]?: EventHandler<EventOf<EventNames[K]>, T> };

    /** `on:name` for the events the DOM types know; any other name is covered by the index signature. */
    type NativeEventProps<T> = {
      [K in keyof HTMLElementEventMap as `on:${K}`]?: EventHandler<HTMLElementEventMap[K], T>;
    };

    // Listed one by one: TypeScript does not check a hyphenated name against an index signature.
    type AriaName =
      | 'activedescendant'
      | 'atomic'
      | 'autocomplete'
      | 'braillelabel'
      | 'brailleroledescription'
      | 'busy'
      | 'checked'
      | 'colcount'
      | 'colindex'
      | 'colindextext'
      | 'colspan'
      | 'controls'
      | 'current'
      | 'describedby'
      | 'description'
      | 'details'
      | 'disabled'
      | 'errormessage'
      | 'expanded'
      | 'flowto'
      | 'haspopup'
      | 'hidden'
      | 'invalid'
      | 'keyshortcuts'
      | 'label'
      | 'labelledby'
      | 'level'
      | 'live'
      | 'modal'
      | 'multiline'
      | 'multiselectable'
      | 'orientation'
      | 'owns'
      | 'placeholder'
      | 'posinset'
      | 'pressed'
      | 'readonly'
      | 'relevant'
      | 'required'
      | 'roledescription'
      | 'rowcount'
      | 'rowindex'
      | 'rowindextext'
      | 'rowspan'
      | 'selected'
      | 'setsize'
      | 'sort'
      | 'valuemax'
      | 'valuemin'
      | 'valuenow'
      | 'valuetext';

    /** `true` and `false` are rejected: ARIA states are the words 'true' and 'false'. */
    type AriaProps = { [K in AriaName as `aria-${K}`]?: number | string | null | undefined };

    /** What every element takes, in all three namespaces. */
    interface BaseAttributes<T> extends EventProps<T>, NativeEventProps<T>, AriaProps {
      children?: Renderable;
      /** A function called with the element, an object whose `current` is set, or a variable to assign. */
      ref?: T | ((el: T) => unknown) | { current?: T | null | undefined } | undefined;
      // Custom events: annotate the parameter, as in `(e: CustomEvent<Detail>) => …`.
      // biome-ignore lint/suspicious/noExplicitAny: the event type of a custom name is unknown here.
      [name: `on:${string}`]: EventHandler<any, T>;
      [name: `use:${string}`]: unknown;
      [name: `prop:${string}`]: unknown;
      [name: `attr:${string}`]: Num | boolean;

      class?: Str | boolean;
      className?: Str | boolean;
      classList?: Record<string, unknown> | null | undefined;
      style?: string | { [property: string]: Num } | null | undefined;
      /** Parses markup: never give it untrusted text. No `undefined`, which would be written as text. */
      innerHTML?: string;
      id?: Num;
      role?: Str;
      tabindex?: Num;
      lang?: Str;
      slot?: Str;
      part?: Str;
      nonce?: Str;
      autofocus?: Bool;
    }

    interface HTMLAttributes<T> extends BaseAttributes<T> {
      accesskey?: Str;
      autocapitalize?: Str;
      autocorrect?: Enum<'on' | 'off'>;
      contenteditable?: Enum<'true' | 'false' | 'plaintext-only'> | true;
      dir?: Enum<'ltr' | 'rtl' | 'auto'>;
      draggable?: Enum<'true' | 'false'>;
      enterkeyhint?: Str;
      exportparts?: Str;
      hidden?: Bool | 'until-found';
      inert?: Bool;
      inputmode?: Str;
      is?: Str;
      itemid?: Str;
      itemprop?: Str;
      itemref?: Str;
      itemscope?: Bool;
      itemtype?: Str;
      popover?: Enum<'auto' | 'manual' | 'hint'> | true;
      spellcheck?: Enum<'true' | 'false'>;
      title?: Str;
      translate?: Enum<'yes' | 'no'>;
      writingsuggestions?: Enum<'true' | 'false'>;
    }

    /** An HTML element with its own text, number and boolean attributes. */
    type HTML<T, S extends string = never, N extends string = never, B extends string = never> = HTMLAttributes<T> &
      Strs<S> &
      Nums<N> &
      Bools<B>;

    type LinkStrs = 'href' | 'target' | 'rel' | 'download' | 'ping' | 'hreflang' | 'type' | 'referrerpolicy';
    type ResourceStrs = 'crossorigin' | 'referrerpolicy' | 'fetchpriority';
    /** Attributes of the controls that belong to a form. */
    type ControlStrs = 'name' | 'form';
    type SubmitStrs = 'formaction' | 'formenctype' | 'formmethod' | 'formtarget';
    type InvokerStrs = 'popovertarget' | 'popovertargetaction' | 'command' | 'commandfor';
    type MediaStrs = 'src' | 'crossorigin' | 'preload';
    type MediaBools = 'autoplay' | 'controls' | 'loop' | 'muted';
    type CellStrs = 'headers' | 'abbr' | 'scope';
    type CellNums = 'colspan' | 'rowspan';

    /** The elements with attributes of their own; the others take `HTMLAttributes`. */
    interface HTMLElementAttributes {
      // Also the SVG `<a>`, which shares the name.
      a: HTML<HTMLAnchorElement, LinkStrs | 'xlink:href'> & SVGPresentation;
      area: HTML<HTMLAreaElement, LinkStrs | 'alt' | 'coords' | 'shape'>;
      audio: HTML<HTMLAudioElement, MediaStrs | 'controlslist', never, MediaBools | 'disableremoteplayback'>;
      base: HTML<HTMLBaseElement, 'href' | 'target'>;
      blockquote: HTML<HTMLQuoteElement, 'cite'>;
      body: HTML<HTMLBodyElement>;
      button: HTML<
        HTMLButtonElement,
        ControlStrs | SubmitStrs | InvokerStrs | 'type',
        'value',
        'disabled' | 'formnovalidate'
      >;
      canvas: HTML<HTMLCanvasElement, never, 'width' | 'height'>;
      col: HTML<HTMLTableColElement, never, 'span'>;
      colgroup: HTML<HTMLTableColElement, never, 'span'>;
      data: HTML<HTMLDataElement, never, 'value'>;
      del: HTML<HTMLModElement, 'cite' | 'datetime'>;
      details: HTML<HTMLDetailsElement, 'name', never, 'open'>;
      dialog: HTML<HTMLDialogElement, 'closedby', never, 'open'>;
      embed: HTML<HTMLEmbedElement, 'src' | 'type', 'width' | 'height'>;
      fieldset: HTML<HTMLFieldSetElement, ControlStrs, never, 'disabled'>;
      form: HTML<
        HTMLFormElement,
        'action' | 'method' | 'enctype' | 'target' | 'name' | 'rel' | 'autocomplete' | 'accept-charset',
        never,
        'novalidate'
      >;
      iframe: HTML<
        HTMLIFrameElement,
        'src' | 'name' | 'sandbox' | 'allow' | 'loading' | 'referrerpolicy',
        'width' | 'height',
        'allowfullscreen'
      >;
      img: HTML<
        HTMLImageElement,
        ResourceStrs | 'src' | 'srcset' | 'sizes' | 'alt' | 'loading' | 'decoding' | 'usemap',
        'width' | 'height',
        'ismap'
      >;
      input: HTML<
        HTMLInputElement,
        | ControlStrs
        | SubmitStrs
        | 'popovertarget'
        | 'popovertargetaction'
        | 'type'
        | 'accept'
        | 'alt'
        | 'autocomplete'
        | 'capture'
        | 'dirname'
        | 'list'
        | 'pattern'
        | 'placeholder'
        | 'src',
        'value' | 'max' | 'maxlength' | 'min' | 'minlength' | 'size' | 'step' | 'width' | 'height',
        'checked' | 'disabled' | 'formnovalidate' | 'multiple' | 'readonly' | 'required' | 'webkitdirectory'
      >;
      ins: HTML<HTMLModElement, 'cite' | 'datetime'>;
      label: HTML<HTMLLabelElement, 'for'>;
      li: HTML<HTMLLIElement, never, 'value'>;
      link: HTML<
        HTMLLinkElement,
        | ResourceStrs
        | 'href'
        | 'rel'
        | 'as'
        | 'type'
        | 'media'
        | 'integrity'
        | 'hreflang'
        | 'sizes'
        | 'imagesrcset'
        | 'imagesizes'
        | 'color'
        | 'blocking',
        never,
        'disabled'
      >;
      map: HTML<HTMLMapElement, 'name'>;
      meta: HTML<HTMLMetaElement, 'name' | 'content' | 'charset' | 'http-equiv' | 'media' | 'property'>;
      meter: HTML<HTMLMeterElement, never, 'value' | 'min' | 'max' | 'low' | 'high' | 'optimum'>;
      object: HTML<HTMLObjectElement, ControlStrs | 'data' | 'type', 'width' | 'height'>;
      ol: HTML<HTMLOListElement, 'type', 'start', 'reversed'>;
      optgroup: HTML<HTMLOptGroupElement, 'label', never, 'disabled'>;
      option: HTML<HTMLOptionElement, 'label', 'value', 'disabled' | 'selected'>;
      output: HTML<HTMLOutputElement, ControlStrs | 'for', 'value'>;
      progress: HTML<HTMLProgressElement, never, 'value' | 'max'>;
      q: HTML<HTMLQuoteElement, 'cite'>;
      script: HTML<
        HTMLScriptElement,
        ResourceStrs | 'src' | 'type' | 'integrity' | 'blocking',
        never,
        'async' | 'defer' | 'nomodule'
      >;
      select: HTML<
        HTMLSelectElement,
        ControlStrs | 'autocomplete',
        'value' | 'size',
        'disabled' | 'multiple' | 'required'
      >;
      slot: HTML<HTMLSlotElement, 'name'>;
      source: HTML<HTMLSourceElement, 'src' | 'srcset' | 'sizes' | 'type' | 'media', 'width' | 'height'>;
      style: HTML<HTMLStyleElement, 'media' | 'type' | 'blocking', never, 'disabled'>;
      table: HTML<HTMLTableElement>;
      td: HTML<HTMLTableCellElement, CellStrs, CellNums>;
      template: HTML<
        HTMLTemplateElement,
        'shadowrootmode',
        never,
        'shadowrootclonable' | 'shadowrootdelegatesfocus' | 'shadowrootserializable'
      >;
      textarea: HTML<
        HTMLTextAreaElement,
        ControlStrs | 'autocomplete' | 'dirname' | 'placeholder' | 'wrap',
        'value' | 'cols' | 'rows' | 'maxlength' | 'minlength',
        'disabled' | 'readonly' | 'required'
      >;
      th: HTML<HTMLTableCellElement, CellStrs, CellNums>;
      time: HTML<HTMLTimeElement, 'datetime'>;
      track: HTML<HTMLTrackElement, 'src' | 'kind' | 'label' | 'srclang', never, 'default'>;
      video: HTML<
        HTMLVideoElement,
        MediaStrs | 'poster' | 'controlslist',
        'width' | 'height',
        MediaBools | 'playsinline' | 'disablepictureinpicture' | 'disableremoteplayback'
      >;
    }

    type HTMLElements = {
      [K in keyof HTMLElementTagNameMap]: K extends keyof HTMLElementAttributes
        ? HTMLElementAttributes[K]
        : HTMLAttributes<HTMLElementTagNameMap[K]>;
    };

    /** SVG presentation attributes: also CSS properties. */
    type SVGPresentation = Strs<
      | 'alignment-baseline'
      | 'clip-path'
      | 'clip-rule'
      | 'color'
      | 'color-interpolation'
      | 'color-interpolation-filters'
      | 'cursor'
      | 'direction'
      | 'display'
      | 'dominant-baseline'
      | 'fill'
      | 'fill-rule'
      | 'filter'
      | 'flood-color'
      | 'font-family'
      | 'font-style'
      | 'font-variant'
      | 'image-rendering'
      | 'lighting-color'
      | 'marker-end'
      | 'marker-mid'
      | 'marker-start'
      | 'mask'
      | 'overflow'
      | 'paint-order'
      | 'pointer-events'
      | 'shape-rendering'
      | 'stop-color'
      | 'stroke'
      | 'stroke-linecap'
      | 'stroke-linejoin'
      | 'text-anchor'
      | 'text-decoration'
      | 'text-rendering'
      | 'transform'
      | 'transform-origin'
      | 'vector-effect'
      | 'visibility'
      | 'writing-mode'
    > &
      Nums<
        | 'baseline-shift'
        | 'fill-opacity'
        | 'flood-opacity'
        | 'font-size'
        | 'font-stretch'
        | 'font-weight'
        | 'letter-spacing'
        | 'opacity'
        | 'stop-opacity'
        | 'stroke-dasharray'
        | 'stroke-dashoffset'
        | 'stroke-miterlimit'
        | 'stroke-opacity'
        | 'stroke-width'
        | 'word-spacing'
      >;

    /** The attributes of SVG elements, in one set for all of them. Names are case-sensitive. */
    type SVGAttributes<T> = BaseAttributes<T> &
      SVGPresentation &
      Strs<
        | 'xmlns'
        | 'xmlns:xlink'
        | 'xml:space'
        | 'version'
        | 'mask-type'
        | 'attributeType'
        | 'xlink:href'
        | 'xlink:title'
        | 'href'
        | 'target'
        | 'rel'
        | 'download'
        | 'crossorigin'
        | 'type'
        | 'media'
        | 'viewBox'
        | 'preserveAspectRatio'
        | 'd'
        | 'points'
        | 'clipPathUnits'
        | 'gradientUnits'
        | 'gradientTransform'
        | 'spreadMethod'
        | 'patternUnits'
        | 'patternContentUnits'
        | 'patternTransform'
        | 'maskUnits'
        | 'maskContentUnits'
        | 'markerUnits'
        | 'orient'
        | 'filterUnits'
        | 'primitiveUnits'
        | 'in'
        | 'in2'
        | 'result'
        | 'mode'
        | 'operator'
        | 'values'
        | 'tableValues'
        | 'edgeMode'
        | 'kernelMatrix'
        | 'order'
        | 'stitchTiles'
        | 'xChannelSelector'
        | 'yChannelSelector'
        | 'lengthAdjust'
        | 'method'
        | 'spacing'
        | 'side'
        | 'attributeName'
        | 'begin'
        | 'end'
        | 'dur'
        | 'repeatDur'
        | 'restart'
        | 'calcMode'
        | 'keyTimes'
        | 'keySplines'
        | 'keyPoints'
        | 'additive'
        | 'accumulate'
        | 'path'
        | 'systemLanguage'
      > &
      Nums<
        | 'x'
        | 'y'
        | 'x1'
        | 'x2'
        | 'y1'
        | 'y2'
        | 'z'
        | 'cx'
        | 'cy'
        | 'r'
        | 'rx'
        | 'ry'
        | 'fx'
        | 'fy'
        | 'fr'
        | 'dx'
        | 'dy'
        | 'width'
        | 'height'
        | 'offset'
        | 'rotate'
        | 'pathLength'
        | 'textLength'
        | 'startOffset'
        | 'refX'
        | 'refY'
        | 'markerWidth'
        | 'markerHeight'
        | 'stdDeviation'
        | 'scale'
        | 'seed'
        | 'baseFrequency'
        | 'numOctaves'
        | 'k1'
        | 'k2'
        | 'k3'
        | 'k4'
        | 'amplitude'
        | 'exponent'
        | 'intercept'
        | 'slope'
        | 'radius'
        | 'bias'
        | 'divisor'
        | 'targetX'
        | 'targetY'
        | 'surfaceScale'
        | 'diffuseConstant'
        | 'specularConstant'
        | 'specularExponent'
        | 'azimuth'
        | 'elevation'
        | 'limitingConeAngle'
        | 'pointsAtX'
        | 'pointsAtY'
        | 'pointsAtZ'
        | 'from'
        | 'to'
        | 'by'
        | 'min'
        | 'max'
        | 'repeatCount'
      > &
      Bools<'preserveAlpha'> & { focusable?: Enum<'true' | 'false' | 'auto'> };

    // The names HTML has too (`a`, `script`, `style`, `title`) are typed as HTML, as `Dynamic` creates them.
    type SVGElements = {
      [K in Exclude<keyof SVGElementTagNameMap, keyof HTMLElementTagNameMap>]: SVGAttributes<SVGElementTagNameMap[K]>;
    };

    /** The attributes of MathML elements, in one set for all of them. */
    type MathMLAttributes<T> = BaseAttributes<T> &
      Strs<
        | 'xmlns'
        | 'href'
        | 'dir'
        | 'display'
        | 'alttext'
        | 'encoding'
        | 'mathbackground'
        | 'mathcolor'
        | 'mathvariant'
        | 'form'
        | 'columnalign'
        | 'rowalign'
        | 'actiontype'
      > &
      Nums<
        | 'mathsize'
        | 'scriptlevel'
        | 'linethickness'
        | 'lspace'
        | 'rspace'
        | 'minsize'
        | 'maxsize'
        | 'width'
        | 'height'
        | 'depth'
        | 'voffset'
        | 'columnspan'
        | 'rowspan'
        | 'selection'
      > & {
        [name in
          | 'accent'
          | 'accentunder'
          | 'displaystyle'
          | 'fence'
          | 'largeop'
          | 'movablelimits'
          | 'separator'
          | 'stretchy'
          | 'symmetric']?: Enum<'true' | 'false'>;
      };

    type MathMLElements = {
      // Without `a`, which HTML has too.
      [K in Exclude<keyof MathMLElementTagNameMap, keyof HTMLElementTagNameMap>]: MathMLAttributes<
        MathMLElementTagNameMap[K]
      >;
    };

    interface IntrinsicElements extends HTMLElements, SVGElements, MathMLElements {}
  }
}
