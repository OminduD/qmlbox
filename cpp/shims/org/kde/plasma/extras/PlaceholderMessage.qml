import QtQuick
import QtQuick.Controls 2.15 as Controls

Column {
    id: placeholder
    property string text: ""
    property string explanation: ""
    property string iconName: ""
    property var helpfulAction: null
    spacing: 8

    Controls.Label {
        anchors.horizontalCenter: parent.horizontalCenter
        text: placeholder.text
        font.bold: true
        visible: text !== ""
    }
    Controls.Label {
        anchors.horizontalCenter: parent.horizontalCenter
        text: placeholder.explanation
        opacity: 0.75
        visible: text !== ""
    }
}
