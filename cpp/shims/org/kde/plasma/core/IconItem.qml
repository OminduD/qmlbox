import QtQuick
import QtQuick.Controls as Controls

Item {
    id: iconItem
    property var source: ""
    property bool active: true
    property bool usesPlasmaTheme: false
    property bool animated: true
    property color color: "transparent"

    implicitWidth: 32
    implicitHeight: 32
    opacity: enabled ? 1 : 0.5

    readonly property string iconSource: source ? String(source) : ""
    readonly property bool isFile: iconSource.includes("/") || /\.[a-z0-9]+$/i.test(iconSource)
    readonly property bool valid: isFile ? image.status === Image.Ready : iconSource.length > 0

    Image {
        id: image
        anchors.fill: parent
        source: iconItem.isFile && iconItem.parent
                ? Qt.resolvedUrl(iconItem.iconSource, iconItem.parent) : ""
        fillMode: Image.PreserveAspectFit
        visible: iconItem.isFile
    }

    Controls.ToolButton {
        anchors.fill: parent
        visible: !iconItem.isFile && iconItem.iconSource.length > 0
        display: Controls.AbstractButton.IconOnly
        focusPolicy: Qt.NoFocus
        hoverEnabled: false
        padding: 0
        background: null
        icon.name: iconItem.iconSource
        icon.width: width
        icon.height: height
        icon.color: iconItem.color
    }
}
