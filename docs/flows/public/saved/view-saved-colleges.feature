@flow:PUB-SAVED-VIEW @role:public @ui-verified
Feature: View saved colleges
  As a student I want to see every college I saved so that I can return to my shortlist.

  Background:
    Given I am signed in as a student and I open the "Saved Colleges" page

  Scenario: Student with saved colleges sees the list
    When the page loads
    Then I see "Colleges you have saved for later. Unsave or compare anytime."
    And I see each saved college as a card with its photo, name and actions

  Scenario: Student has saved nothing
    Given I have not saved any college
    When the page loads
    Then I see "No saved colleges"
    And I see "Tap the heart on any college to save it here for later."
    And I see the link "Search colleges"

  Scenario: A saved college has been unpublished or removed
    Given a college I saved is no longer published
    When the page loads
    Then I see "Unpublished or removed colleges"
    And I see the "Unpublished" badge with "This college is no longer published or has been removed."
    And I see a "Remove" button for it

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Saved Colleges" page
    Then I am asked to sign in as a student before I can see any saved colleges
