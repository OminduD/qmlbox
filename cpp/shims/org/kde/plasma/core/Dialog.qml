import QtQuick

Item {
    id: dialog
    visible: false
    property Item mainItem: null
    property Item visualParent: null
    property int location: 0
    property int type: 0
    property int flags: 0
    property bool outputOnly: false
    property bool hideOnWindowDeactivate: true
    property int backgroundHints: 1
}
