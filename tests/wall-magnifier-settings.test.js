const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function settings(touch = true, saved = null) {
    const nodes = ['wallMagnifierSelect', 'wallMagnifierSelectInline'].map(id => ({ id, value: 'off', hidden: false }));
    const storage = { getItem: jest.fn(() => saved), setItem: jest.fn() };
    const context = {
        navigator: { maxTouchPoints: touch ? 1 : 0 },
        window: { addEventListener() {} },
        document: { addEventListener() {}, getElementById: id => nodes.find(n => n.id === id), querySelectorAll: () => nodes },
        localStorage: storage, setTimeout: jest.fn(), clearTimeout: jest.fn()
    };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../frontend/js/ui.js'), 'utf8') + '\nthis.ui = UI;', context);
    return { ui: context.ui, storage, nodes };
}

test('magnifier defaults off and restores a saved choice on both forms', () => {
    const { ui, nodes } = settings();
    ui.loadWallMagnifierPreference();
    expect(ui.wallMagnifierEnabled).toBe(false);
    expect(nodes.every(n => !n.hidden && n.value === 'off')).toBe(true);
    const restored = settings(true, 'on');
    restored.ui.loadWallMagnifierPreference();
    expect(restored.ui.wallMagnifierEnabled).toBe(true);
    expect(restored.nodes.every(n => n.value === 'on')).toBe(true);
});

test('saving either form persists and synchronizes the other form', () => {
    const { ui, storage, nodes } = settings();
    nodes[1].value = 'on';
    ui.saveWallMagnifierPreference('wallMagnifierSelectInline');
    expect(storage.setItem).toHaveBeenCalledWith('quoridor-wall-magnifier', 'on');
    expect(ui.wallMagnifierEnabled).toBe(true);
    expect(nodes[0].value).toBe('on');
    nodes[0].value = 'off';
    ui.saveWallMagnifierPreference('wallMagnifierSelect');
    expect(ui.wallMagnifierEnabled).toBe(false);
    expect(nodes[1].value).toBe('off');
});

test('desktop hides touch settings without discarding the stored preference', () => {
    const { ui, nodes } = settings(false, 'on');
    ui.loadWallMagnifierPreference();
    expect(nodes.every(n => n.hidden)).toBe(true);
    expect(ui.wallMagnifierEnabled).toBe(true);
});

test('blocked local storage retains a usable in-memory setting', () => {
    const { ui, nodes, storage } = settings();
    storage.getItem.mockImplementation(() => { throw new Error('blocked'); });
    storage.setItem.mockImplementation(() => { throw new Error('blocked'); });
    ui.loadWallMagnifierPreference();
    nodes[0].value = 'on';
    ui.saveWallMagnifierPreference('wallMagnifierSelect');
    expect(ui.wallMagnifierEnabled).toBe(true);
});
