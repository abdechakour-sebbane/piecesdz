package com.piecesdz.app.ui.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.piecesdz.app.data.AppContainer
import com.piecesdz.app.data.Offer
import com.piecesdz.app.data.PiecesApi
import com.piecesdz.app.data.Wilaya
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

enum class SortMode(val apiValue: String?) { RELEVANCE(null), PRICE("price") }

data class SearchParams(
    val query: String = "",
    val wilayaCode: Int? = null,
    val inStockOnly: Boolean = false,
    val sort: SortMode = SortMode.RELEVANCE,
    val nonce: Int = 0, // bumped by "retry" so the same params search again
)

sealed interface ResultsState {
    data object Idle : ResultsState
    data object Loading : ResultsState
    data object Empty : ResultsState
    data object Failed : ResultsState
    data class Success(val count: Int, val offers: List<Offer>) : ResultsState
}

class SearchViewModel : ViewModel() {
    private val api: PiecesApi = AppContainer.api

    private val _params = MutableStateFlow(SearchParams())
    val params: StateFlow<SearchParams> = _params.asStateFlow()

    private val _wilayas = MutableStateFlow<List<Wilaya>>(emptyList())
    val wilayas: StateFlow<List<Wilaya>> = _wilayas.asStateFlow()

    // Waits until the person pauses typing, then searches. A newer search cancels an older one.
    @OptIn(FlowPreview::class, ExperimentalCoroutinesApi::class)
    val results: StateFlow<ResultsState> = _params
        .debounce(350)
        .distinctUntilChanged()
        .flatMapLatest { p ->
            flow {
                if (p.query.trim().length < 2) {
                    emit(ResultsState.Idle)
                    return@flow
                }
                emit(ResultsState.Loading)
                emit(
                    try {
                        val r = api.search(
                            query = p.query.trim(),
                            wilaya = p.wilayaCode,
                            sort = p.sort.apiValue,
                            inStock = if (p.inStockOnly) true else null,
                        )
                        if (r.results.isEmpty()) ResultsState.Empty
                        else ResultsState.Success(r.count, r.results)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        ResultsState.Failed
                    },
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ResultsState.Idle)

    init {
        viewModelScope.launch {
            try {
                _wilayas.value = api.wilayas().wilayas
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // The filter simply stays empty; searching still works.
            }
        }
    }

    fun onQueryChange(value: String) = _params.update { it.copy(query = value) }
    fun onWilayaChange(code: Int?) = _params.update { it.copy(wilayaCode = code) }
    fun onInStockChange(value: Boolean) = _params.update { it.copy(inStockOnly = value) }
    fun onSortChange(sort: SortMode) = _params.update { it.copy(sort = sort) }
    fun retry() = _params.update { it.copy(nonce = it.nonce + 1) }
}
