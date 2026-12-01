import QtQuick 2.9
import QtQuick.Controls 2.5
import QtQuick.Controls.Material 2.1

CheckBox {
    width: 120
    height: 37
    background: Rectangle {
        anchors.fill: parent
        color: "transparent"
        border.width: 4
        border.color: "grey"
    }
    text:"Multiple P.F."
    Material.accent: "cyan"
    Material.foreground: "white"
}
