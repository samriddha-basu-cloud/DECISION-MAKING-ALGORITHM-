import QtQuick.Controls 2.5
import QtQuick.Controls.Material 2.3
import QtQuick 2.9

Drawer
{
    id:item
    interactive: true
    dragMargin :0
    background: Rectangle
    {
        anchors.fill:parent
        color:Material.backgroundColor
    }

    ScrollView
    {
        anchors.fill: parent
        contentHeight: column.height

        Column
        {
            id:column
            width: item.width

            SidePanelItem
            {
                labelName:"Electre"
                onClicked:
                {
                    loadMethod("M-polar fuzzy ELECTRE-1","Electre1.qml")
                    sidePanel.close();
                }
            }

            SidePanelItem
            {
                labelName:"Topsis"
                onClicked:
                {
                    loadMethod("M-polar fuzzy TOPSIS", "Topsis.qml")
                    sidePanel.close();
                }
            }

            SidePanelItem
            {
                labelName:"Promethee"
                onClicked:
                {
                    loadMethod("M-polar fuzzy PROMETHEE","Promethee.qml")
                    sidePanel.close();
                }
            }
        }
    }

}










