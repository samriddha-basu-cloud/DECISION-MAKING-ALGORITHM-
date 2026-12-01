import QtQuick 2.9
import QtQuick.Controls 2.5

Button{
    id:control
    background: Rectangle{
        id:backgroundRect
        implicitHeight: 35
        implicitWidth: 40
        color: "#cc525252"
        radius: 2

        Rectangle{
            anchors.fill: parent
            radius: 2
            color: (control.hovered && control.enabled) ? "#808d8d8d" : "transparent"
        }
    }

    onClicked:{
        forceActiveFocus();
    }

    contentItem: Text{
        anchors.centerIn: parent
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        text: control.text
        font.pointSize: 15
        font.capitalization: Font.AllUppercase
        color: control.enabled ? "white" : "grey"
    }
}
