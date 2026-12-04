package com.piecesdz.app.ui.store

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.piecesdz.app.data.AppContainer
import com.piecesdz.app.data.Store
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

sealed interface StoreUiState {
    data object Loading : StoreUiState
    data object Failed : StoreUiState
    data class Success(val store: Store) : StoreUiState
}

class StoreViewModel(savedStateHandle: SavedStateHandle) : ViewModel() {
    private val storeId: Int = checkNotNull(savedStateHandle["id"])

    private val _state = MutableStateFlow<StoreUiState>(StoreUiState.Loading)
    val state: StateFlow<StoreUiState> = _state.asStateFlow()

    init { load() }

    fun load() {
        _state.value = StoreUiState.Loading
        viewModelScope.launch {
            _state.value = try {
                StoreUiState.Success(AppContainer.api.store(storeId))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                StoreUiState.Failed
            }
        }
    }
}
