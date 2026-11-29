import QtQuick

Item {
    id: inlineMsg
    enum MessageType { Information = 0, Positive = 1, Warning = 2, Error = 3 }
    property int type: 0
    property string text: ""
    property var actions: []
    property bool showCloseButton: false
    property var icon: ({})
    implicitHeight: visible ? 36 : 0
    visible: false
}
