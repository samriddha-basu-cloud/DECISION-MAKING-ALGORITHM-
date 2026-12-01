import QtQuick.Controls 2.5
import QtQuick 2.9
import QtQuick.Controls.Material 2.3

Item
{  id:item
    width: parent.width
    height: width*0.2>100?100:width*0.2<40?40:width*0.2 //min40 ,max100
    signal clicked
    property string labelName:""
    Rectangle
    {
        anchors.fill: parent
        border.width: 2
        border.color: Material.accentColor
        color:  Material.backgroundColor
        MouseArea
        {
            anchors.fill: parent
            onClicked: item.clicked();
        }
        Text
        {
            id: iconName
            text: labelName
            anchors.left: parent.left
            anchors.leftMargin: 15
            width: (parent.width-parent.height)*0.9
            height: parent.height
            color: Material.primaryTextColor
            font.pixelSize: width*0.08
            verticalAlignment: Text.AlignVCenter
        }
    }
}
