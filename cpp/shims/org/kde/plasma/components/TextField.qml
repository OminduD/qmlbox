import QtQuick
import QtQuick.Controls 2.15 as Controls

Controls.TextField {
    property bool clearButtonShown: false

    Controls.ToolButton {
        anchors.right: parent.right
        anchors.rightMargin: 2
        anchors.verticalCenter: parent.verticalCenter
        height: parent.height
        text: "×"
        visible: parent.clearButtonShown && parent.text.length > 0
        focusPolicy: Qt.NoFocus
        onClicked: parent.clear()
    }
}
