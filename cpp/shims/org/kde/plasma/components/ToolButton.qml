import QtQuick.Controls 2.15 as Controls

Controls.ToolButton {
    id: control
    property alias iconSource: control.icon.source
    property alias iconName: control.icon.name
    property string tooltip: ""
}
