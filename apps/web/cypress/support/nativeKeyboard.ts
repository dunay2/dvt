/** Replace Monaco text through the browser instead of the editor's backing textarea value. */
export function replaceNativeEditorText(editor: string, value: string): void {
  cy.get(editor).find('.view-lines').click(80, 9);
  cy.get(editor).find('textarea.inputarea').should('be.focused');
  pressEditorShortcut('a');
  pressNativeKey('Delete');
  cy.get(editor)
    .find('.view-lines')
    .should(($lines) => expect($lines.text().trim(), 'editor text was cleared').to.equal(''));
  cy.then(() =>
    Cypress.automation('remote:debugger:protocol', {
      command: 'Input.insertText',
      params: { text: value },
    })
  );
}

/** Use native select-all and undo so Monaco retains the editor's undo stack. */
export function pressEditorShortcut(key: 'a' | 'z'): void {
  const virtualKey = key.toUpperCase().charCodeAt(0);
  const shortcut = {
    key,
    code: `Key${key.toUpperCase()}`,
    windowsVirtualKeyCode: virtualKey,
    nativeVirtualKeyCode: virtualKey,
  };
  cy.then(async () => {
    await Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: {
        ...shortcut,
        type: 'rawKeyDown',
        modifiers: Cypress.platform === 'darwin' ? 4 : 2,
      },
    });
    await Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: { ...shortcut, type: 'keyUp', modifiers: 0 },
    });
  });
}

/** Send complete native keys when Chromium's default action needs more than Cypress supplies. */
export function pressNativeKey(
  key:
    | 'Enter'
    | 'Space'
    | 'Escape'
    | 'Home'
    | 'End'
    | 'ArrowUp'
    | 'ArrowDown'
    | 'ArrowLeft'
    | 'Delete'
    | 'Backspace',
  modifiers: Readonly<{ alt?: boolean; shift?: boolean }> = {}
): void {
  const keyCode = {
    Enter: 13,
    Space: 32,
    Escape: 27,
    Home: 36,
    End: 35,
    ArrowLeft: 37,
    ArrowUp: 38,
    ArrowDown: 40,
    Delete: 46,
    Backspace: 8,
  }[key];
  const nativeKey = key === 'Space' ? ' ' : key;
  const textByKey: Partial<Record<typeof key, string>> = { Enter: '\r', Space: ' ' };
  const text = textByKey[key];
  // Chromium's protocol mask is Alt=1 and Shift=8; zero also clears stale modifier intent.
  const modifierMask = (modifiers.alt === true ? 1 : 0) | (modifiers.shift === true ? 8 : 0);
  let received: KeyboardEvent | undefined;
  let expectedTarget: Element | null = null;
  // A DOM-focused control alone does not prove Chromium is targeting the AUT frame.
  cy.window().then((window) => {
    window.focus();
  });
  cy.document()
    .should((document) => {
      expect(document.hasFocus(), 'the application document owns native keyboard focus').to.equal(
        true
      );
      expect(document.activeElement, 'a control owns native keyboard focus').not.to.equal(
        document.body
      );
    })
    .then((document) => {
      expectedTarget = document.activeElement;
      document.addEventListener(
        'keydown',
        (event) => {
          received = event;
        },
        { once: true, capture: true }
      );
    });
  for (const type of ['keyDown', 'keyUp']) {
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Input.dispatchKeyEvent',
        params: {
          type,
          key: nativeKey,
          code: key,
          windowsVirtualKeyCode: keyCode,
          nativeVirtualKeyCode: keyCode,
          modifiers: modifierMask,
          ...(type === 'keyDown' && text != null ? { text, unmodifiedText: text } : {}),
        },
      })
    );
  }
  cy.then(() => {
    expect(received?.key, 'the application received the requested native key').to.equal(nativeKey);
    expect(received?.code, 'the application received the requested key code').to.equal(key);
    expect(received?.isTrusted, 'the key originated in Chromium').to.equal(true);
    expect(received?.target, 'the focused application control received the key').to.equal(
      expectedTarget
    );
    expect(received?.altKey, 'the requested Alt modifier arrived').to.equal(modifiers.alt === true);
    expect(received?.shiftKey, 'the requested Shift modifier arrived').to.equal(
      modifiers.shift === true
    );
  });
}
