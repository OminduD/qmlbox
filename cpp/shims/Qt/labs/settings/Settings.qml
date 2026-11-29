import QtQuick

QtObject {
    id: settings
    property string category: ""
    property string fileName: ""
    property url location: ""

    readonly property var _store: ({})

    function value(key, defaultValue) {
        if (Object.prototype.hasOwnProperty.call(_store, key))
            return _store[key]
        return defaultValue !== undefined ? defaultValue : null
    }
    function setValue(key, val) {
        _store[key] = val
    }
    function sync() {}
}
