import QtQuick
import QtQuick.Controls 2.15 as Controls

Controls.Label {
    id: heading
    property int level: 1
    property int type: 0
    font.pixelSize: level === 1 ? 26 : level === 2 ? 22 : level === 3 ? 18 : level === 4 ? 15 : 13
    font.bold: level <= 2
}
