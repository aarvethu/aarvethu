@flow:ADM-COLLEGE-CLASSIFY @role:admin @ui-verified
Feature: Classify a college's ownership and category
  As a Super Admin I want to set a college ownership type and categories so that students find it in the right groups.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin classifies a college
    When I see "Institution type", "Ownership" and "Category"
    And I choose an ownership type and "Pick 1–8 categories"
    And I save
    Then the classification is saved

  Scenario: Nothing is chosen
    When I try to save without a category or ownership
    Then I see "Pick 1–8 categories and an ownership type."
    And nothing is saved

  Scenario: Categories have not loaded yet
    Then I see "Loading categories…" then "Could not save categories." with "Retry" when they fail
