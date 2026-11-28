pragma Singleton
import QtQml

QtObject {
    readonly property int gridUnit: 18
    readonly property int smallSpacing: 4
    readonly property int largeSpacing: 8
    readonly property int veryShortDuration: 50
    readonly property int shortDuration: 100
    readonly property int longDuration: 200
    readonly property int veryLongDuration: 400
    readonly property var iconSizes: ({
        small: 16, smallMedium: 22, medium: 32, large: 48, huge: 64, enormous: 128
    })
}
