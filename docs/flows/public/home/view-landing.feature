@flow:PUB-HOME-VIEW @role:public @ui-verified
Feature: View the landing page
  As a visitor I want to see what AARVETHU offers so that I can decide whether to search for a college here.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor sees the landing page
    When the landing page loads
    Then I see the heading "Find the right college for a" and "brighter you."
    And I see the line "Discover, compare and apply to accredited colleges — with verified seats, honest fees and no paid rankings."
    And I see the search box "Search colleges, courses, cities…", the state selector "All India" and the "Search" button
    And I see "Platform at a glance" with the counts of verified colleges, courses, career partners and applications
    And I see the "Ask a Guide" button

  Scenario: Visitor sees colleges and categories
    When I scroll down
    Then I see "Popular Colleges" with category tabs starting with "All" and the link "View all colleges →"
    And I see "Explore by Category" with "View all categories →"
    And I see the founding campaign "Founding 100+ Partners" with "Be among the first 100+ institutions on AARVETHU." and the button "Partner With Us"
    And I see the partner logo rails with tiles that open the partner websites

  Scenario: College list cannot load
    Given the college list is slow to answer
    When the page loads
    Then I see "High traffic right now" while it waits
    And if it still fails I see "Unable to load colleges" with "Please try again later."

  Scenario: Signed-in student still sees the public landing page
    Given I am signed in as a student
    When I open the landing page
    Then I see the same landing page and can still use "Ask a Guide"
