package com.piecesdz.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.piecesdz.app.ui.search.SearchScreen
import com.piecesdz.app.ui.store.StoreScreen
import com.piecesdz.app.ui.theme.PiecesTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            PiecesTheme {
                val nav = rememberNavController()
                NavHost(navController = nav, startDestination = "search") {
                    composable("search") {
                        SearchScreen(onOpenStore = { id -> nav.navigate("store/$id") })
                    }
                    composable(
                        route = "store/{id}",
                        arguments = listOf(navArgument("id") { type = NavType.IntType }),
                    ) {
                        StoreScreen(onBack = { nav.popBackStack() })
                    }
                }
            }
        }
    }
}
